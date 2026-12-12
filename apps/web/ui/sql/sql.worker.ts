/// <reference lib="webworker" />
import { PGlite } from "@electric-sql/pglite";
import type { SqlStep, SqlTask } from "@tintelix/schema";
import { buildReplay, checkSqlTask, pgliteDb, runInRollback, runStep, SHOP_SQL, type Db } from "@tintelix/sql";

/** Runs PGlite off the main thread: one shop database, one request at a time. */

type Request = { id: number; op: "warm" | "run" | "check" | "replay" | "step"; sql?: string; task?: SqlTask; walk?: SqlStep[]; i?: number; setup?: string; transactions?: boolean };

/** Set by warm: the lesson teaches transactions, so its runs and checks play BEGIN … COMMIT on a savepoint. */
let savepoints = false;

const scope = self as unknown as DedicatedWorkerGlobalScope;
let db: Promise<Db> | null = null;
/** The shop, plus the lesson's setup (committed) the first time; warm is always the worker's first request. */
const open = (setup?: string) => (db ??= PGlite.create().then(async (pg) => {
  await pg.exec(SHOP_SQL);
  if (setup) await pg.exec(setup);
  return pgliteDb(pg);
}));

async function handle({ op, sql = "", task, walk, i = 0, setup, transactions }: Request): Promise<unknown> {
  const shop = await open(setup);
  if (op === "warm") {
    savepoints = !!transactions;
    return true;
  }
  if (op === "step") return runStep(shop, walk ?? [], i);
  if (op === "run") return (await runInRollback(shop, sql, undefined, { savepoints })).outcome;
  if (op === "check") return checkSqlTask(shop, task!, sql, { savepoints });
  return buildReplay(shop, sql, { savepoints });
}

let chain: Promise<unknown> = Promise.resolve();
scope.onmessage = (e: MessageEvent<Request>) => {
  const req = e.data;
  chain = chain.then(async () => {
    try {
      scope.postMessage({ id: req.id, ok: true, data: await handle(req) });
    } catch (err) {
      scope.postMessage({ id: req.id, ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });
};
