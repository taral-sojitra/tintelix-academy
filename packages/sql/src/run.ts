import type { ResultSet } from "./compare";
import type { Db, QueryResult } from "./db";
import { plainError } from "./errors";

export type RunOutcome =
  | { ok: true; result: ResultSet; command: string; rowCount: number; ms: number }
  | { ok: false; message: string; code?: string };

/** Each statement's text and first keyword (upper-cased); strings, quoted names and comments are skipped over. */
export function splitStatements(sql: string): { kind: string; text: string }[] {
  const out: { kind: string; text: string }[] = [];
  let begin = 0;
  let word = "";
  let seen = false;
  const end = (at: number) => {
    if (word) out.push({ kind: word.toUpperCase(), text: sql.slice(begin, at).trim() });
    word = "";
    seen = false;
    begin = at + 1;
  };
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i]!;
    const next = sql[i + 1];
    if (c === "-" && next === "-") { while (i < sql.length && sql[i] !== "\n") i++; if (word) seen = true; continue; }
    if (c === "/" && next === "*") { const j = sql.indexOf("*/", i + 2); i = j < 0 ? sql.length : j + 1; if (word) seen = true; continue; }
    // E'…' strings take backslash escapes, so E'\'' is one string: skip escaped characters inside it.
    if (c === "'" && /[Ee]/.test(sql[i - 1] ?? "") && !/\w/.test(sql[i - 2] ?? "")) {
      let j = i + 1;
      while (j < sql.length && sql[j] !== "'") j += sql[j] === "\\" ? 2 : 1;
      i = Math.min(j, sql.length);
      seen = true;
      continue;
    }
    if (c === "'" || c === '"') { const j = sql.indexOf(c, i + 1); i = j < 0 ? sql.length : j; seen = true; continue; }
    if (c === "$") {
      const tag = /^\$[A-Za-z_]*\$/.exec(sql.slice(i))?.[0];
      if (tag) { const j = sql.indexOf(tag, i + tag.length); i = j < 0 ? sql.length : j + tag.length - 1; seen = true; continue; }
    }
    if (c === ";") { end(i); continue; }
    if (!seen && /[A-Za-z]/.test(c)) { word += c; continue; }
    if (word || /\S/.test(c)) seen = true;
  }
  end(sql.length);
  return out;
}

/** The first keyword of each statement, upper-cased. */
export function statementKinds(sql: string): string[] {
  return splitStatements(sql).map((s) => s.kind);
}

const TRANSACTION = new Set(["BEGIN", "COMMIT", "ROLLBACK", "SAVEPOINT", "RELEASE", "END", "START", "ABORT"]);
export const hasTransactionControl = (kinds: string[]) => kinds.some((k) => TRANSACTION.has(k));

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

export function failure(e: unknown): RunOutcome {
  const err = e as { code?: string; message?: string; detail?: string };
  const message = err?.message ?? String(e);
  return err?.code ? { ok: false, message: plainError(err.code, message, err.detail), code: err.code } : { ok: false, message: plainError(undefined, message) };
}

/** The last statement's result. PGlite's affectedRows adds up over one exec call, so subtract the one before. */
function success(results: QueryResult[], command: string, ms: number): RunOutcome {
  const r = results[results.length - 1];
  const before = results.length > 1 ? (results[results.length - 2]?.affectedRows ?? 0) : 0;
  const columns = r?.fields.map((f) => f.name) ?? [];
  const rows = r?.rows ?? [];
  return { ok: true, result: { columns, rows }, command, rowCount: columns.length ? rows.length : (r?.affectedRows ?? 0) - before, ms };
}

/** An unknown column that is really an AS name used too early gets its own explanation. */
function explainAlias(outcome: RunOutcome, sql: string): RunOutcome {
  if (outcome.ok || outcome.code !== "42703") return outcome;
  const name = /There's no column called (\S+)\. /.exec(outcome.message)?.[1];
  const bare = name?.replace(/[^\w]/g, "");
  if (!name || !new RegExp(`\\bAS\\s+"?${bare}"?\\b`, "i").test(sql)) return outcome;
  // Repeating a window in WHERE fails too, so a window's name gets different advice.
  if (new RegExp(`\\bOVER\\s*\\([^()]*(?:\\([^()]*\\)[^()]*)*\\)\\s*AS\\s+"?${bare}"?\\b`, "i").test(sql))
    return { ...outcome, message: `${name} is a name you gave with AS to a window, but WHERE and HAVING run before windows are worked out. Number the rows in a WITH step, then filter in the main query.` };
  return { ...outcome, message: `${name} is a name you gave with AS, but WHERE and HAVING run before SELECT names its columns. Repeat the expression instead.` };
}

export interface RunOptions {
  /** Turn the learner's BEGIN, COMMIT and ROLLBACK into a savepoint inside the outer rollback (LLD §13: walk steps, and lessons with transactions). */
  savepoints?: boolean;
  /** Values for $1, $2…, sent apart from the SQL, so they stay values whatever they say. The query must be one statement. */
  params?: string[];
  /** Statements to run first, inside the same rollback: a walk step's earlier changes, for a query sent with params. */
  prelude?: string;
}

/** The SQL with string literals and comments taken out, so a "$1" inside quotes isn't counted as a parameter. */
/** The SQL with string contents and comments blanked out, so a search finds only code. */
export const codeOnly = (sql: string) => sql.replace(/\b[Ee]'(?:[^'\\]|\\.)*'/g, "''").replace(/'(?:[^']|'')*'/g, "''").replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
/** Whether the SQL uses $1, $2… parameters. */
export const usesParams = (sql: string) => /\$\d+/.test(codeOnly(sql));

const BEGINS = new Set(["BEGIN", "START"]);
const COMMITS = new Set(["COMMIT", "END"]);
const ROLLBACKS = new Set(["ROLLBACK", "ABORT"]);
/** ROLLBACK [WORK | TRANSACTION] TO [SAVEPOINT] x, after any leading comments: it goes back inside the transaction, not out of it. */
export const isRollbackTo = (text: string) =>
  /^(?:ROLLBACK|ABORT)(?:\s+(?:WORK|TRANSACTION))?\s+TO\b/i.test(text.replace(/^(?:\s+|--[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)*/, ""));
/** A bare ROLLBACK ends the transaction; ROLLBACK TO SAVEPOINT x only goes back inside it. */
const endsTransaction = (s: { kind: string; text: string }) => COMMITS.has(s.kind) || (ROLLBACKS.has(s.kind) && !isRollbackTo(s.text));
const ROLLED_BACK = "The transaction was rolled back, so none of its changes were kept.";

/**
 * Runs statements one at a time, with the learner's BEGIN as SAVEPOINT learner, COMMIT as its release and ROLLBACK as a
 * roll back to it. An error inside the learner's transaction rolls back to the savepoint, as Postgres would abort it,
 * so a verify query can still run. COMMIT or ROLLBACK with no transaction open is skipped: Postgres only warns.
 */
async function runWithSavepoints(db: Db, sql: string): Promise<{ outcome: RunOutcome; usable: boolean }> {
  const statements = splitStatements(sql);
  let open = false;
  for (const st of statements) {
    if (BEGINS.has(st.kind)) {
      if (open) return { outcome: { ok: false, message: "A transaction is already open. COMMIT or ROLLBACK it before you BEGIN another." }, usable: true };
      open = true;
    } else if (endsTransaction(st)) open = false;
  }
  open = false;
  let last: QueryResult[] = [];
  // What the run ends on: the last statement that really ran, or the transaction a COMMIT or ROLLBACK ended, with the rows it changed.
  let lastKind = statements[statements.length - 1]!.kind;
  let ended: { command: "COMMIT" | "ROLLBACK"; rows: number } | null = null;
  let changed = 0;
  const t0 = now();
  for (const st of statements) {
    let text: string | null = st.text;
    if (BEGINS.has(st.kind)) {
      text = "SAVEPOINT learner";
      open = true;
      changed = 0;
    } else if (endsTransaction(st)) {
      text = open ? (COMMITS.has(st.kind) ? "RELEASE SAVEPOINT learner" : "ROLLBACK TO SAVEPOINT learner; RELEASE SAVEPOINT learner") : null;
      if (open) ended = { command: COMMITS.has(st.kind) ? "COMMIT" : "ROLLBACK", rows: changed };
      open = false;
    }
    if (text === null) continue;
    try {
      last = await db.exec(text);
      if (text === st.text) {
        lastKind = st.kind;
        ended = null;
        if (open && st.kind !== "SELECT" && !TRANSACTION.has(st.kind)) changed += last[last.length - 1]?.affectedRows ?? 0;
      }
    } catch (e) {
      const f = explainAlias(failure(e), st.text);
      if (!open || f.ok) return { outcome: f, usable: false };
      await db.exec("ROLLBACK TO SAVEPOINT learner; RELEASE SAVEPOINT learner");
      return { outcome: { ...f, message: `${f.message} ${ROLLED_BACK}` }, usable: true };
    }
  }
  if (ended) return { outcome: { ok: true, result: { columns: [], rows: [] }, command: ended.command, rowCount: ended.rows, ms: now() - t0 }, usable: true };
  return { outcome: success(last, lastKind === "WITH" && last[last.length - 1]?.fields.length ? "SELECT" : lastKind, now() - t0), usable: true };
}

/**
 * Runs the learner's SQL inside BEGIN … ROLLBACK, so every run starts from the untouched shop.
 * `after` (a verify query) runs in the same transaction, after the learner's statements.
 */
export async function runInRollback(db: Db, sql: string, after?: string, opts: RunOptions = {}): Promise<{ outcome: RunOutcome; after?: RunOutcome }> {
  const kinds = statementKinds(sql);
  if (!kinds.length) return { outcome: { ok: false, message: "Write a query first." } };
  // Values go only to a query that uses them: one with no $1 just runs as written.
  const params = opts.params && usesParams(sql) ? opts.params : undefined;
  if (params && kinds.length > 1) return { outcome: { ok: false, message: "A query sent with parameters must be a single statement." } };
  if (!opts.params && usesParams(sql)) return { outcome: { ok: false, message: "This query uses $1, but nothing is sent with it." } };
  // Sequences don't roll back, so an earlier run's inserts would move the next id on. Nothing a run adds is kept, so neither is that.
  if (kinds.some((k) => k !== "SELECT")) await resetSequences(db);
  if (hasTransactionControl(kinds) && opts.savepoints) {
    await db.exec("BEGIN");
    try {
      const { outcome, usable } = await runWithSavepoints(db, sql);
      if (!after || !usable) return { outcome };
      try {
        return { outcome, after: success(await db.exec(after), "SELECT", 0) };
      } catch (e) {
        return { outcome, after: failure(e) };
      }
    } finally {
      await db.exec("ROLLBACK");
    }
  }
  if (hasTransactionControl(kinds)) {
    return { outcome: { ok: false, message: "Every query here runs inside its own transaction, which is thrown away afterwards, so leave out BEGIN, COMMIT and ROLLBACK." } };
  }
  await db.exec("BEGIN");
  try {
    let outcome: RunOutcome;
    if (opts.prelude) await db.exec(opts.prelude);
    const t0 = now();
    try {
      const results = params ? [await db.query(sql, params)] : await db.exec(sql);
      const kind = kinds[kinds.length - 1]!;
      outcome = success(results, kind === "WITH" && results[results.length - 1]?.fields.length ? "SELECT" : kind, now() - t0);
    } catch (e) {
      return { outcome: explainAlias(failure(e), sql) };
    }
    if (!after) return { outcome };
    try {
      return { outcome, after: success(await db.exec(after), "SELECT", 0) };
    } catch (e) {
      return { outcome, after: failure(e) };
    }
  } finally {
    await db.exec("ROLLBACK");
  }
}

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
/** Point every serial column's sequence just past its table's highest value, so the next id is the same on every run. */
export const resetSequences = (db: Db) => db.exec(RESET_SEQUENCES);
