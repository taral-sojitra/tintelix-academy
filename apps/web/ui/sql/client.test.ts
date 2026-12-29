import { afterEach, describe, expect, it, vi } from "vitest";
import { SqlClient, type WorkerLike } from "./client";

type Msg = { id: number; op: string; sql?: string };

/** A stand-in worker: `answer` decides the reply to each message, or returns undefined to stay silent. */
function fakeWorkers(answer: (m: Msg, n: number) => unknown) {
  const made: (WorkerLike & { posted: Msg[]; terminated: boolean })[] = [];
  const make = () => {
    const n = made.length;
    const w = {
      posted: [] as Msg[],
      terminated: false,
      onmessage: null as ((e: MessageEvent) => void) | null,
      postMessage(m: Msg) {
        w.posted.push(m);
        const data = answer(m, n);
        if (data !== undefined) queueMicrotask(() => w.onmessage?.({ data: { id: m.id, ok: true, data } } as MessageEvent));
      },
      terminate() { w.terminated = true; },
    };
    made.push(w);
    return w;
  };
  return { make, made };
}

const result = { ok: true, result: { columns: ["n"], rows: [[1]] }, command: "SELECT", rowCount: 1, ms: 2 };

afterEach(() => { vi.useRealTimers(); });

describe("SqlClient", () => {
  it("warms the database before the first query", async () => {
    const { make, made } = fakeWorkers((m) => (m.op === "warm" ? true : result));
    const client = new SqlClient(make);
    expect(await client.run("SELECT 1")).toEqual(result);
    expect(made[0]!.posted.map((m) => m.op)).toEqual(["warm", "run"]);
  });

  it("says a database that couldn't start can be tried again, before suggesting a reload", async () => {
    const make = () => {
      const w: WorkerLike & { onmessage: ((e: MessageEvent) => void) | null } = {
        onmessage: null,
        postMessage(m: Msg) { queueMicrotask(() => w.onmessage?.({ data: { id: m.id, ok: false, error: "boot" } } as MessageEvent)); },
        terminate() {},
      };
      return w;
    };
    const out = await new SqlClient(make).run("SELECT 1");
    expect(out).toMatchObject({ ok: false, message: "The practice database couldn't start. Try again, and if it still won't, reload the page." });
  });

  it("restarts after a timeout", async () => {
    vi.useFakeTimers();
    const { make, made } = fakeWorkers((m, n) => (m.op === "warm" ? true : n === 0 ? undefined : result));
    const client = new SqlClient(make, 3000);
    const slow = client.run("SELECT count(*) FROM generate_series(1, 1e12)");
    await vi.advanceTimersByTimeAsync(3000);
    expect(await slow).toEqual({ ok: false, message: "That query took longer than 3 seconds, so it was stopped." });
    expect(made[0]!.terminated).toBe(true);
    const next = client.run("SELECT 1");
    await vi.advanceTimersByTimeAsync(10);
    expect(await next).toEqual(result);
    expect(made).toHaveLength(2);
  });

  it("asks the worker for a walkthrough step", async () => {
    const run = { outcome: null, replay: null, snapshot: [] };
    const { make, made } = fakeWorkers((m) => (m.op === "warm" ? true : run));
    const client = new SqlClient(make);
    expect(await client.step([], 0)).toEqual(run);
    expect(made[0]!.posted.map((m) => m.op)).toEqual(["warm", "step"]);
  });

  it("says a step took too long when the worker doesn't answer", async () => {
    vi.useFakeTimers();
    const { make } = fakeWorkers((m) => (m.op === "warm" ? true : undefined));
    const client = new SqlClient(make, 3000);
    let done: unknown;
    void client.step([], 0).then((r) => (done = r));
    await vi.advanceTimersByTimeAsync(10000);
    expect(done).toEqual({ error: "That step took too long to work out. Try it again." });
  });

  it("sends the lesson's setup with warm", async () => {
    const { make, made } = fakeWorkers((m) => (m.op === "warm" ? true : result));
    const client = new SqlClient(make);
    client.setSetup("CREATE TABLE t (id int)");
    await client.run("SELECT 1");
    expect(made[0]!.posted[0]).toMatchObject({ op: "warm", setup: "CREATE TABLE t (id int)" });
  });

  it("sends whether the lesson allows transactions with warm", async () => {
    const { make, made } = fakeWorkers((m) => (m.op === "warm" ? true : result));
    const client = new SqlClient(make);
    client.setTransactions(true);
    await client.run("SELECT 1");
    expect(made[0]!.posted[0]).toMatchObject({ op: "warm", transactions: true });
  });

  it("runs the lesson's setup again after a restart", async () => {
    vi.useFakeTimers();
    const { make, made } = fakeWorkers((m, n) => (m.op === "warm" ? true : n === 0 ? undefined : result));
    const client = new SqlClient(make, 3000);
    client.setSetup("CREATE TABLE t (id int)");
    const slow = client.run("SELECT pg_sleep(10)");
    await vi.advanceTimersByTimeAsync(3000);
    await slow;
    const next = client.run("SELECT 1");
    await vi.advanceTimersByTimeAsync(10);
    await next;
    expect(made[1]!.posted[0]).toMatchObject({ op: "warm", setup: "CREATE TABLE t (id int)" });
  });

  it("sends one request at a time", async () => {
    const { make, made } = fakeWorkers((m) => (m.op === "warm" ? true : result));
    const client = new SqlClient(make);
    await Promise.all([client.run("SELECT 1"), client.replay("SELECT 2")]);
    expect(made[0]!.posted.map((m) => m.op)).toEqual(["warm", "run", "replay"]);
  });

  it("gives a replay longer than a run, and says the replay took too long", async () => {
    vi.useFakeTimers();
    const { make } = fakeWorkers((m) => (m.op === "warm" ? true : undefined));
    const client = new SqlClient(make, 3000);
    let done: unknown;
    void client.replay("SELECT 1").then((r) => (done = r));
    await vi.advanceTimersByTimeAsync(3000);
    expect(done).toBeUndefined();
    await vi.advanceTimersByTimeAsync(7000);
    expect(done).toEqual({ supported: false, reason: "The replay took too long to build, so here's just the result." });
  });

  it("gives each kind of request its own timeout answer", async () => {
    vi.useFakeTimers();
    const { make } = fakeWorkers((m) => (m.op === "warm" ? true : undefined));
    const client = new SqlClient(make, 3000);
    const check = client.check({ id: "t", prompt: "p", starter: "s", hint: "h", solution: "SELECT 1", ordered: false }, "SELECT 1");
    await vi.advanceTimersByTimeAsync(3000);
    expect((await check).feedback).toEqual({ ok: false, kind: "error", message: "That query took longer than 3 seconds, so it was stopped." });
  });

  it("says when the database is ready, starting it if needed, and false when it can't start", async () => {
    const { make, made } = fakeWorkers((m) => (m.op === "warm" ? true : result));
    const client = new SqlClient(make);
    expect(await client.ready()).toBe(true);
    expect(made[0]!.posted.map((m) => m.op)).toEqual(["warm"]);
    expect(await client.run("SELECT 1")).toEqual(result);
    expect(made).toHaveLength(1);
    const failing = new SqlClient(() => {
      const w: WorkerLike & { onmessage: ((e: MessageEvent) => void) | null } = {
        onmessage: null,
        postMessage(m: Msg) { queueMicrotask(() => w.onmessage?.({ data: { id: m.id, ok: false, error: "boot" } } as MessageEvent)); },
        terminate() {},
      };
      return w;
    });
    expect(await failing.ready()).toBe(false);
  });

  it("stays stopped once disposed: a request waiting on the start doesn't start another worker", async () => {
    let warm: (() => void) | null = null;
    const made: { terminated: boolean }[] = [];
    const make = () => {
      const w = {
        terminated: false,
        onmessage: null as ((e: MessageEvent) => void) | null,
        postMessage(m: Msg) {
          const reply = () => w.onmessage?.({ data: { id: m.id, ok: true, data: m.op === "warm" ? true : result } } as MessageEvent);
          if (m.op === "warm") warm = reply;
          else queueMicrotask(reply);
        },
        terminate() { w.terminated = true; },
      };
      made.push(w);
      return w;
    };
    const client = new SqlClient(make);
    const starting = client.ready();
    const waiting = client.run("SELECT 1");
    await Promise.resolve();
    client.dispose();
    expect(await starting).toBe(false);
    expect(await waiting).toMatchObject({ ok: false });
    expect(await client.ready()).toBe(false);
    expect(made).toHaveLength(1);
    expect(made.every((w) => w.terminated)).toBe(true);
    (warm as (() => void) | null)?.();
  });
});
