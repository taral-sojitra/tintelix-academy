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

/** What a scene adds to a step. requests: each call the app sent the database. */
export type SceneRun = { kind: "requests"; sent: { sql: string; rows: number; ms: number }[] };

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

/** The step's tables after the prelude, inside a rollback so the shop is left as it was. */
async function snapshot(db: Db, prelude: string, tables: string[]): Promise<TableSnapshot[]> {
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
  const { outcome } = await runInRollback(db, text);
  const run: StepRun = { outcome, replay: null };
  if (outcome.ok) run.replay = await buildReplay(db, text);
  else if (step.tables) run.snapshot = await snapshot(db, prelude, step.tables);
  if (step.scene?.kind === "requests") run.scene = { kind: "requests", sent: [{ sql: step.sql, rows: outcome.ok ? outcome.rowCount : 0, ms: outcome.ok ? outcome.ms : 0 }] };
  return run;
}
