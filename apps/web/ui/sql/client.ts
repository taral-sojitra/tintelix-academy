import type { SqlStep, SqlTask } from "@tintelix/schema";
import type { Checked, Replay, RunOutcome, StepRun } from "@tintelix/sql";

/** The part of a Worker the client uses, so tests can stand in for it. */
export interface WorkerLike {
  onmessage: ((e: MessageEvent) => void) | null;
  onerror?: ((e: ErrorEvent) => void) | null;
  postMessage(message: unknown): void;
  terminate(): void;
}

type Reply = { ok: boolean; data?: unknown; error?: string };

/**
 * Talks to the PGlite worker. Requests go one at a time (each run is its own BEGIN … ROLLBACK on one
 * connection). A request over `timeoutMs` stops the worker; the next request starts a fresh one.
 */
export class SqlClient {
  private worker: WorkerLike | null = null;
  private warm: Promise<Reply> | null = null;
  private nextId = 1;
  private pending = new Map<number, (r: Reply) => void>();
  private queue: Promise<unknown> = Promise.resolve();
  /** The lesson's setup, sent with every warm so a restarted worker rebuilds it too. */
  private setupSql: string | undefined;
  /** Whether the lesson's runs may use BEGIN, COMMIT and ROLLBACK, played on a savepoint; sent with warm, like the setup. */
  private transactions = false;
  /** Set by dispose: from then on nothing starts a worker again, not even a request that was waiting on the start. */
  private disposed = false;

  constructor(
    private readonly make: () => WorkerLike,
    private readonly timeoutMs = 3000,
    private readonly bootMs = 60000,
    /** A replay reruns the query once per clause, so it gets longer than one run. */
    private readonly replayMs = 10000,
  ) {}

  private get timeoutMessage() {
    return `That query took longer than ${this.timeoutMs / 1000} seconds, so it was stopped.`;
  }

  private why(r: Reply): string {
    if (r.error === "timeout") return this.timeoutMessage;
    if (r.error === "boot") return "The practice database couldn't start. Try again, and if it still won't, reload the page.";
    return `Something went wrong running that: ${r.error}`;
  }

  private start() {
    const w = this.make();
    w.onmessage = (e) => {
      const reply = e.data as Reply & { id: number };
      const done = this.pending.get(reply.id);
      if (done) { this.pending.delete(reply.id); done(reply); }
    };
    w.onerror = () => this.stop("boot");
    this.worker = w;
    this.warm = this.send("warm", { ...(this.setupSql ? { setup: this.setupSql } : {}), ...(this.transactions ? { transactions: true } : {}) }, this.bootMs);
  }

  private send(op: string, body: object, ms: number): Promise<Reply> {
    const w = this.worker!;
    const id = this.nextId++;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.stop("restarted");
        resolve({ ok: false, error: "timeout" });
      }, ms);
      this.pending.set(id, (r) => { clearTimeout(timer); resolve(r); });
      w.postMessage({ id, op, ...body });
    });
  }

  private stop(error: string) {
    this.worker?.terminate();
    this.worker = null;
    this.warm = null;
    const waiting = [...this.pending.values()];
    this.pending.clear();
    for (const done of waiting) done({ ok: false, error });
  }

  private call(op: string, body: object, ms = this.timeoutMs): Promise<Reply> {
    const job = this.queue.then(async (): Promise<Reply> => {
      if (this.disposed) return { ok: false, error: "restarted" };
      if (!this.worker) this.start();
      const warmed = await this.warm!;
      if (!warmed.ok) { this.stop("boot"); return { ok: false, error: "boot" }; }
      return this.send(op, body, ms);
    });
    this.queue = job.catch(() => undefined);
    return job;
  }

  /** Starts the database if it isn't running and says whether it came up, queued behind any request already waiting. */
  async ready(): Promise<boolean> {
    const job = this.queue.then(async () => {
      if (this.disposed) return false;
      if (!this.worker) this.start();
      const warmed = await this.warm!;
      if (!warmed.ok) this.stop("boot");
      return warmed.ok;
    });
    this.queue = job.catch(() => undefined);
    return job;
  }

  async run(sql: string): Promise<RunOutcome> {
    const r = await this.call("run", { sql });
    return r.ok ? (r.data as RunOutcome) : { ok: false, message: this.why(r) };
  }

  async check(task: SqlTask, sql: string): Promise<Checked> {
    const r = await this.call("check", { sql, task });
    if (r.ok) return r.data as Checked;
    const message = this.why(r);
    return { run: { ok: false, message }, feedback: { ok: false, kind: "error", message } };
  }

  async replay(sql: string): Promise<Replay> {
    const r = await this.call("replay", { sql }, this.replayMs);
    if (r.ok) return r.data as Replay;
    return { supported: false, reason: r.error === "timeout" ? "The replay took too long to build, so here's just the result." : this.why(r) };
  }

  /** SQL the worker runs once after loading the shop, before anything else; call it before the first request. */
  setSetup(sql: string | undefined) {
    this.setupSql = sql;
  }

  /** Lets the lesson's runs and checks use transaction control; call it before the first request. */
  setTransactions(on: boolean | undefined) {
    this.transactions = !!on;
  }

  /** Step i of a walkthrough, worked out from a clean shop; it gets a replay's time, since it builds one. */
  async step(walk: SqlStep[], i: number): Promise<StepRun | { error: string }> {
    const r = await this.call("step", { walk, i }, this.replayMs);
    if (r.ok) return r.data as StepRun;
    return { error: r.error === "timeout" ? "That step took too long to work out. Try it again." : this.why(r) };
  }

  dispose() {
    this.disposed = true;
    this.stop("restarted");
  }
}

/** The client the pages use: PGlite in a module worker of its own. */
export const workerClient = () => new SqlClient(() => new Worker(new URL("./sql.worker.ts", import.meta.url), { type: "module" }));
