import type { SqlStep } from "@tintelix/schema";
import type { Db } from "./db";
import { buildReplay, MAX_FRAME_ROWS, type Replay } from "./frames";
import { runInRollback, type RunOutcome } from "./run";

/** One table as the Database panel shows it when there's no replay. */
export interface TableSnapshot {
  table: string;
  columns: string[];
  /** At most MAX_FRAME_ROWS rows; `total` is the full count. */
  rows: unknown[][];
  total: number;
}

/** What a scene adds to a step. requests: each call the app sent the database. meter: what the query cost. */
export type SceneRun =
  | { kind: "requests"; sent: { sql: string; rows: number; ms: number }[] }
  | { kind: "meter"; rowsRead: number; pages: number; returned: number };

type PlanNode = Record<string, unknown> & { Plans?: PlanNode[] };

/** Rows read: what each scan returned plus what its filter threw away, over every loop. Pages: the top node's buffers. */
function cost(plan: PlanNode): { rowsRead: number; pages: number } {
  let rowsRead = 0;
  const walk = (n: PlanNode) => {
    if (String(n["Node Type"]).includes("Scan")) {
      const loops = Number(n["Actual Loops"] ?? 1);
      rowsRead += (Number(n["Actual Rows"] ?? 0) + Number(n["Rows Removed by Filter"] ?? 0)) * loops;
    }
    for (const c of n.Plans ?? []) walk(c);
  };
  walk(plan);
  return { rowsRead, pages: Number(plan["Shared Hit Blocks"] ?? 0) + Number(plan["Shared Read Blocks"] ?? 0) };
}

/** EXPLAIN ANALYZE runs the query for real, so it goes after the prelude, inside a rollback. */
async function meter(db: Db, prelude: string, sql: string) {
  await resetSequences(db);
  await db.exec("BEGIN");
  try {
    if (prelude) await db.exec(prelude);
    const raw = (await db.query(`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${sql}`)).rows[0]![0];
    const json = (typeof raw === "string" ? JSON.parse(raw) : raw) as { Plan: PlanNode }[];
    return cost(json[0]!.Plan);
  } finally {
    await db.exec("ROLLBACK");
  }
}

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
const RESET_SEQUENCES = `DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT s.oid::regclass::text AS seq, t.oid::regclass::text AS tbl, a.attname AS col
    FROM pg_class s
    JOIN pg_depend d ON d.objid = s.oid AND d.deptype = 'a'
    JOIN pg_class t ON t.oid = d.refobjid
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = d.refobjsubid
    WHERE s.relkind = 'S'
  LOOP
    EXECUTE format('SELECT setval(%L, COALESCE((SELECT max(%I) FROM %s), 0) + 1, false)', r.seq, r.col, r.tbl);
  END LOOP;
END $$;`;
const resetSequences = (db: Db) => db.exec(RESET_SEQUENCES);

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
  await resetSequences(db);
  const { outcome } = await runInRollback(db, text);
  const run: StepRun = { outcome, replay: null };
  if (outcome.ok) {
    await resetSequences(db);
    run.replay = await buildReplay(db, text);
  }
  else if (step.tables) run.snapshot = await snapshot(db, prelude, step.tables);
  if (step.scene?.kind === "meter" && outcome.ok) run.scene = { kind: "meter", ...(await meter(db, prelude, step.sql)), returned: outcome.rowCount };
  if (step.scene?.kind === "requests") run.scene = { kind: "requests", sent: [{ sql: step.sql, rows: outcome.ok ? outcome.rowCount : 0, ms: outcome.ok ? outcome.ms : 0 }] };
  return run;
}
