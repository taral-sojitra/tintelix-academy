import { explainLast, planTree, type PlanTreeNode } from "./plan";
import type { SqlStep } from "@tintelix/schema";
import type { Db } from "./db";
import { normalise } from "./compare";
import { buildReplay, MAX_FRAME_ROWS, type Mark, type Replay } from "./frames";
import { failure, isRollbackTo, resetSequences, runInRollback, splitStatements, type RunOutcome } from "./run";

/** One table as the Database panel shows it when there's no replay. */
export interface TableSnapshot {
  table: string;
  columns: string[];
  /** At most MAX_FRAME_ROWS rows; `total` is the full count. */
  rows: unknown[][];
  total: number;
}

/**
 * What a scene adds to a step. requests: each call the app sent the database. meter: what the query cost. rewind: the
 * earlier step's run on this step's data, with its rows that this step's result lacks marked gone, and this step's rows
 * the earlier result lacked marked new. Marks are empty when either run failed or their columns differ.
 */
export type SceneRun =
  | { kind: "requests"; sent: { sql: string; rows: number; ms: number; param?: string }[]; capped?: true; wanted?: number }
  | { kind: "meter"; rowsRead: number; pages: number; returned: number; command?: string }
  | { kind: "plan"; analyze: boolean; root: PlanTreeNode }
  | { kind: "rewind"; of: string; title: string; before: RunOutcome; beforeMarks: Mark[]; afterMarks: Mark[] }
  | { kind: "lanes"; names: [string, string]; played: { lane: 0 | 1; sql: string; note: string; waitsFor?: number; outcome: RunOutcome }[] };

type LaneStatement = { lane: 0 | 1; sql: string; note: string; waitsFor?: number };

/**
 * Plays a lanes scene on the one connection, then the step's query, inside one rollback. Each lane's BEGIN is its own
 * savepoint; any other statement runs on a savepoint of its own, so a failure undoes only that statement, as autocommit
 * would, or the whole lane's transaction when one is open.
 */
async function playLanes(db: Db, prelude: string, names: [string, string], statements: LaneStatement[], sql: string): Promise<{ outcome: RunOutcome; scene: SceneRun }> {
  const ok = (command: string, rowCount = 0): RunOutcome => ({ ok: true, result: { columns: [], rows: [] }, command, rowCount, ms: 0 });
  const played: { lane: 0 | 1; sql: string; note: string; waitsFor?: number; outcome: RunOutcome }[] = [];
  await db.exec("BEGIN");
  try {
    if (prelude) await db.exec(prelude);
    await resetSequences(db);
    const open = [false, false];
    // A lane whose transaction failed: Postgres answers its COMMIT with ROLLBACK.
    const failed = [false, false];
    for (const st of statements) {
      const name = `lane_${st.lane}`;
      const kind = splitStatements(st.sql)[0]?.kind ?? "";
      const rollbackTo = isRollbackTo(st.sql);
      if (kind === "BEGIN" || kind === "START") {
        await db.exec(`SAVEPOINT ${name}`);
        open[st.lane] = true;
        failed[st.lane] = false;
        played.push({ ...st, outcome: ok("BEGIN") });
        continue;
      }
      if (kind === "COMMIT" || kind === "END" || ((kind === "ROLLBACK" || kind === "ABORT") && !rollbackTo)) {
        if (open[st.lane]) await db.exec(kind === "COMMIT" || kind === "END" ? `RELEASE SAVEPOINT ${name}` : `ROLLBACK TO SAVEPOINT ${name}; RELEASE SAVEPOINT ${name}`);
        open[st.lane] = false;
        const committing = kind === "COMMIT" || kind === "END";
        played.push({ ...st, outcome: ok(committing && !failed[st.lane] ? "COMMIT" : "ROLLBACK") });
        failed[st.lane] = false;
        continue;
      }
      if (failed[st.lane]) {
        played.push({ ...st, outcome: { ok: false, message: "Ignored: this transaction already failed, so Postgres runs nothing more in it until COMMIT or ROLLBACK." } });
        continue;
      }
      await db.exec("SAVEPOINT lane_statement");
      try {
        const results = await db.exec(st.sql);
        await db.exec("RELEASE SAVEPOINT lane_statement");
        const r = results[results.length - 1];
        const columns = r?.fields.map((f) => f.name) ?? [];
        played.push({ ...st, outcome: { ok: true, result: { columns, rows: r?.rows ?? [] }, command: kind, rowCount: columns.length ? (r?.rows.length ?? 0) : (r?.affectedRows ?? 0), ms: 0 } });
      } catch (e) {
        await db.exec("ROLLBACK TO SAVEPOINT lane_statement; RELEASE SAVEPOINT lane_statement");
        const f = failure(e);
        if (open[st.lane] && !f.ok) {
          await db.exec(`ROLLBACK TO SAVEPOINT ${name}; RELEASE SAVEPOINT ${name}`);
          open[st.lane] = false;
          failed[st.lane] = true;
          played.push({ ...st, outcome: { ...f, message: `${f.message} The transaction was rolled back, so none of its changes were kept.` } });
        } else played.push({ ...st, outcome: f });
      }
    }
    let outcome: RunOutcome;
    try {
      const results = await db.exec(sql);
      const r = results[results.length - 1];
      const columns = r?.fields.map((f) => f.name) ?? [];
      outcome = { ok: true, result: { columns, rows: r?.rows ?? [] }, command: splitStatements(sql).at(-1)?.kind ?? "SELECT", rowCount: columns.length ? (r?.rows.length ?? 0) : (r?.affectedRows ?? 0), ms: 0 };
    } catch (e) {
      outcome = failure(e);
    }
    return { outcome, scene: { kind: "lanes", names, played } };
  } finally {
    await db.exec("ROLLBACK");
  }
}

const rowKey = (row: unknown[]) => JSON.stringify(row.map(normalise));

/** Marks each row of `rows` that has no partner left in `other`, as a multiset: two equal rows need two partners. */
function unmatched(rows: unknown[][], other: unknown[][], mark: Mark): Mark[] {
  const left = new Map<string, number>();
  for (const r of other) left.set(rowKey(r), (left.get(rowKey(r)) ?? 0) + 1);
  return rows.map((r) => {
    const k = rowKey(r);
    const n = left.get(k) ?? 0;
    if (n === 0) return mark;
    left.set(k, n - 1);
    return "plain";
  });
}

async function rewind(db: Db, walk: SqlStep[], of: string, prelude: string, after: RunOutcome): Promise<SceneRun> {
  const earlier = walk.find((s) => s.id === of)!;
  await resetSequences(db);
  const { outcome: before } = await runInRollback(db, prelude ? `${prelude};\n${earlier.sql}` : earlier.sql!, undefined, { savepoints: true });
  const comparable = before.ok && after.ok && before.result.columns.length === after.result.columns.length;
  return {
    kind: "rewind",
    of,
    title: earlier.title,
    before,
    beforeMarks: comparable ? unmatched(before.result.rows, after.result.rows, "gone") : [],
    afterMarks: comparable ? unmatched(after.result.rows, before.result.rows, "new") : [],
  };
}

type PlanNode = Record<string, unknown> & { Plans?: PlanNode[] };

/**
 * Rows read: what each scan of a table returned plus what its filter threw away, over every loop. Only nodes that read
 * a table count (they name a relation): a bitmap scan's index half and a CTE scan re-read rows already counted.
 * Pages: the top node's buffers.
 */
function cost(plan: PlanNode): { rowsRead: number; pages: number } {
  let rowsRead = 0;
  const walk = (n: PlanNode) => {
    if (n["Relation Name"] !== undefined && String(n["Node Type"]).includes("Scan")) {
      const loops = Number(n["Actual Loops"] ?? 1);
      rowsRead += (Number(n["Actual Rows"] ?? 0) + Number(n["Rows Removed by Filter"] ?? 0)) * loops;
    }
    for (const c of n.Plans ?? []) walk(c);
  };
  walk(plan);
  return { rowsRead, pages: Number(plan["Shared Hit Blocks"] ?? 0) + Number(plan["Shared Read Blocks"] ?? 0) };
}

const meter = async (db: Db, prelude: string, sql: string) => cost(await explainLast(db, prelude, sql, true));

/** Everything the walkthrough's panels need for one step (LLD §13). */
export interface StepRun {
  /** The Result panel; null for a concept step. */
  outcome: RunOutcome | null;
  /** The Database panel's clause-by-clause replay; null for a concept step or a query that failed. */
  replay: Replay | null;
  /** The Database panel when there's no replay: the step's tables. */
  snapshot?: TableSnapshot[];
  scene?: SceneRun;
}

const ident = (name: string) => `"${name.replace(/"/g, '""')}"`;

/**
 * Points every serial column's sequence just past its table's highest value. A sequence ignores ROLLBACK, so
 * without this each run of a step that inserts a row would hand it a higher id than the last. setval itself
 * outlives the rollback, which is what's wanted: the shop's own rows decide the next id.
 */

/** The step's tables after the prelude, inside a rollback so the shop is left as it was. */
async function snapshot(db: Db, prelude: string, tables: string[]): Promise<TableSnapshot[]> {
  await resetSequences(db);
  await db.exec("BEGIN");
  try {
    if (prelude) await db.exec(prelude);
    const out: TableSnapshot[] = [];
    for (const table of tables) {
      const r = await db.query(`SELECT * FROM ${ident(table)} LIMIT ${MAX_FRAME_ROWS}`);
      const total = Number((await db.query(`SELECT count(*) FROM ${ident(table)}`)).rows[0]![0]);
      out.push({ table, columns: r.fields.map((f) => f.name), rows: r.rows, total });
    }
    return out;
  } finally {
    await db.exec("ROLLBACK");
  }
}

/**
 * Works out step `i` of a walk from a clean shop: the data changes of every step up to and including this one
 * run first, then the step's query, all inside one rollback. Nothing carries over from the step shown before.
 */
export async function runStep(db: Db, walk: SqlStep[], i: number): Promise<StepRun> {
  const step = walk[i]!;
  const prelude = walk
    .slice(0, i + 1)
    .map((s) => s.change)
    .filter((c): c is string => !!c)
    .join(";\n");
  if (!step.sql) return { outcome: null, replay: null, snapshot: step.tables ? await snapshot(db, prelude, step.tables) : undefined };
  const text = prelude ? `${prelude};\n${step.sql}` : step.sql;
  if (step.scene?.kind === "lanes") {
    // The lanes run first, so the Result panel shows the state they left; there's no replay of that state.
    const { outcome, scene } = await playLanes(db, prelude, step.scene.names, step.scene.statements, step.sql);
    const run: StepRun = { outcome, replay: null, scene };
    if (step.tables) run.snapshot = await snapshot(db, prelude, step.tables);
    return run;
  }
  await resetSequences(db);
  const { outcome } = step.params
    ? await runInRollback(db, step.sql, undefined, { savepoints: true, params: step.params, prelude })
    : await runInRollback(db, text, undefined, { savepoints: true });
  const run: StepRun = { outcome, replay: null };
  // A scene fills the Database panel in place of the replay, so a step with one isn't replayed: nothing would show it.
  if (outcome.ok && !step.scene) {
    await resetSequences(db);
    run.replay = await buildReplay(db, text, { savepoints: true });
  }
  // A step that failed, or whose query the replay can't take apart, shows the tables it lists instead.
  if (step.tables && (!outcome.ok || (!step.scene && !run.replay?.supported))) run.snapshot = await snapshot(db, prelude, step.tables);
  if (step.scene?.kind === "meter" && outcome.ok) run.scene = { kind: "meter", ...(await meter(db, prelude, step.sql)), returned: outcome.rowCount, command: outcome.command };
  if (step.scene?.kind === "plan" && outcome.ok) run.scene = { kind: "plan", analyze: step.scene.analyze, root: planTree(await explainLast(db, prelude, step.sql, step.scene.analyze)) };
  if (step.scene?.kind === "rewind") run.scene = await rewind(db, walk, step.scene.of, prelude, outcome);
  if (step.scene?.kind === "requests") run.scene = await sendRequests(db, prelude, step.sql, outcome, step.scene.each);
  return run;
}

/** At most this many sends are played for a requests scene (LLD §13). */
const MAX_SENDS = 50;

/**
 * The requests scene: the step's query, then, for the N+1 shape, each.sql once per row with that row's param column as
 * $1, each in its own rollback after the prelude. Stops at MAX_SENDS and says how many the page would have sent.
 */
async function sendRequests(db: Db, prelude: string, sql: string, outcome: RunOutcome, each?: { sql: string; param: string }): Promise<SceneRun> {
  const sent: { sql: string; rows: number; ms: number; param?: string }[] = [{ sql, rows: outcome.ok ? outcome.rowCount : 0, ms: outcome.ok ? outcome.ms : 0 }];
  if (!each || !outcome.ok) return { kind: "requests", sent };
  const col = outcome.result.columns.indexOf(each.param);
  const rows = col < 0 ? [] : outcome.result.rows;
  for (const row of rows.slice(0, MAX_SENDS - 1)) {
    const param = String(row[col]);
    const { outcome: r } = await runInRollback(db, each.sql, undefined, { params: [param], prelude: prelude || undefined });
    sent.push({ sql: each.sql, param, rows: r.ok ? r.rowCount : 0, ms: r.ok ? r.ms : 0 });
  }
  const wanted = 1 + rows.length;
  return wanted > MAX_SENDS ? { kind: "requests", sent, capped: true, wanted } : { kind: "requests", sent, wanted };
}
