import type { SqlTask } from "@tintelix/schema";
import { compareResults, minus, type Feedback } from "./compare";
import type { Db } from "./db";
import { explainLast, type Json } from "./plan";
import { codeOnly, hasTransactionControl, runInRollback, usesParams, splitStatements, statementKinds, type RunOptions, type RunOutcome } from "./run";

/** Statements that change data or tables; a reading task refuses these. Anything else (typos included) goes to Postgres. */
const WRITE = new Set(["INSERT", "UPDATE", "DELETE", "MERGE", "CREATE", "ALTER", "DROP", "TRUNCATE", "GRANT", "REVOKE", "COPY", "VACUUM", "REINDEX", "CLUSTER", "COMMENT", "SECURITY", "REFRESH", "LOCK"]);

export interface Checked {
  run: RunOutcome;
  feedback: Feedback;
}


/** Runs the learner's SQL for a task and says whether it's right, and if not, what's wrong. */
export async function checkSqlTask(db: Db, task: SqlTask, input: string, opts: RunOptions = {}): Promise<Checked> {
  // A task with parameter sets runs once per set; only a query that really uses $1 matches every one.
  if (task.params?.length && !opts.params) {
    // $1 written inside quotes is the text "$1", not the value sent: say so before the rows mislead.
    // Comments aside, but strings kept: a $1 in a comment is no mistake.
    const commentless = input.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
    if (!usesParams(input) && /\$\d/.test(commentless)) {
      const message = /'\$\d+'/.test(commentless)
        ? "'$1' in quotes is just the text $1. Write $1 without quotes, and the value sent fills it."
        : "$1 inside a longer string is just the text $1. Put it outside the quotes and join the pieces, like '%' || $1 || '%'.";
      const run = await runInRollback(db, input, undefined, { ...opts, params: undefined });
      return { run: run.outcome, feedback: { ok: false, kind: "kind", message } };
    }
    let first: Checked | undefined;
    for (const set of task.params) {
      const checked = await checkSqlTask(db, task, input, { ...opts, params: set });
      first ??= checked;
      if (!checked.feedback.ok) {
        const sent = set.map((v, i) => `$${i + 1} = “${v}”`).join(", ");
        return { ...checked, feedback: { ...checked.feedback, message: `With ${sent}: ${checked.feedback.message}` } };
      }
    }
    // All passed: show the run with the first set, the ordinary value the prompt leads with.
    return first!;
  }
  const kind = task.kind ?? "read";
  const kinds = statementKinds(input);

  if (kind === "read" && kinds.some((k) => WRITE.has(k)) && !hasTransactionControl(kinds)) {
    const message = "This task asks you to read rows with SELECT, and that statement changes data or tables instead. Nothing was run.";
    return { run: { ok: false, message }, feedback: { ok: false, kind: "kind", message } };
  }

  if (kind === "read") {
    const mine = await runInRollback(db, input, undefined, opts);
    if (!mine.outcome.ok) return { run: mine.outcome, feedback: { ok: false, kind: "error", message: mine.outcome.message } };
    if (task.usesIndex && /\bSET\s+(LOCAL\s+|SESSION\s+)?enable_\w+/i.test(codeOnly(input))) {
      const message = "Planner settings like enable_seqscan only hide the problem. Leave them alone and give Postgres an index it chooses to use.";
      return { run: mine.outcome, feedback: { ok: false, kind: "kind", message } };
    }
    const want = await runInRollback(db, task.answer ?? task.solution, undefined, opts);
    if (!want.outcome.ok) throw new Error(`Task ${task.id}: the answer fails: ${want.outcome.message}`);
    if (limitsWithoutSorting(input) && sortsThenLimits(task.answer ?? task.solution)) {
      const message = "LIMIT without ORDER BY keeps whichever rows Postgres happens to produce first, and that can change from run to run. Add ORDER BY so LIMIT keeps the rows you mean.";
      return { run: mine.outcome, feedback: { ok: false, kind: "order", message } };
    }
    const feedback = compareResults(want.outcome.result, mine.outcome.result, { ordered: task.ordered, namedColumns: task.namedColumns });
    const missing = feedback.ok ? missingConstruct(task, input) : null;
    if (missing) return { run: mine.outcome, feedback: { ok: false, kind: "kind", message: missing } };
    if (feedback.ok && task.planHas && !planNodes(await explainLast(db, "", input, false, usesParams(input) ? opts.params : undefined)).includes(task.planHas)) {
      const why = PLAN_HAS_WHY[task.planHas];
      const message = `The rows are right, but the query's plan has no ${task.planHas} step${why ? `: ${why}` : ""}.`;
      return { run: mine.outcome, feedback: { ok: false, kind: "plan", message } };
    }
    // EXPLAIN shows LockRows for every row lock; only FOR UPDATE and FOR NO KEY UPDATE keep another checkout from taking the row too.
    if (feedback.ok && task.planHas === "LockRows" && !/\bFOR\s+(NO\s+KEY\s+)?UPDATE\b/i.test(codeOnly(input))) {
      const message = "The rows are right and locked, but only for sharing: FOR SHARE lets another transaction lock them too, and FOR KEY SHARE doesn't even stop its UPDATE. Use FOR UPDATE to hold them until this transaction ends.";
      return { run: mine.outcome, feedback: { ok: false, kind: "plan", message } };
    }
    if (feedback.ok && task.usesIndex) {
      const scanned = wholeTableScans(await explainLast(db, "", input, false, usesParams(input) ? opts.params : undefined));
      if (scanned.length) {
        const message = `The rows are right, but Postgres still reads every row of ${scanned.join(" and ")} (a Seq Scan), so no index is used. Run EXPLAIN on your query to see the plan.`;
        return { run: mine.outcome, feedback: { ok: false, kind: "plan", message } };
      }
    }
    return { run: mine.outcome, feedback };
  }

  const mine = await runInRollback(db, input, task.verify, opts);
  if (!mine.outcome.ok) return { run: mine.outcome, feedback: { ok: false, kind: "error", message: mine.outcome.message } };
  if (!mine.after?.ok) {
    const why = mine.after && !mine.after.ok ? mine.after.message : "";
    return { run: mine.outcome, feedback: { ok: false, kind: "error", message: `Your statement ran, but afterwards the check couldn't: ${why}` } };
  }
  const want = await runInRollback(db, task.solution, task.verify, opts);
  if (!want.outcome.ok || !want.after?.ok) throw new Error(`Task ${task.id}: the solution or its verify query fails`);
  const feedback = compareResults(want.after.result, mine.after.result, { ordered: task.ordered });
  const lacking = feedback.ok ? missingConstruct(task, input) : null;
  if (lacking) return { run: mine.outcome, feedback: { ok: false, kind: "kind", message: lacking } };
  // Rows read back by a SELECT after the write, rather than handed back by the write itself.
  const parts = splitStatements(input).filter((s) => s.text.trim());
  if (feedback.ok && task.returns && parts.length > 1 && parts.at(-1)!.kind === "SELECT" && parts.slice(0, -1).some((p) => WRITE.has(p.kind))) {
    const message = "The rows are right, but the task asks for one statement that changes the rows and hands them back: add RETURNING to it, rather than a separate SELECT.";
    return { run: mine.outcome, feedback: { ok: false, kind: "kind", message } };
  }
  if (feedback.ok && task.countsChanges && mine.outcome.rowCount !== want.outcome.rowCount) {
    const rows = (n: number) => `${n} ${n === 1 ? "row" : "rows"}`;
    const message = `The table ends up right, but your statement changed ${rows(mine.outcome.rowCount)} where the answer changes ${want.outcome.rowCount}. The app reads that count, so it would act as if ${mine.outcome.rowCount > want.outcome.rowCount ? "a row changed" : "nothing changed"}.`;
    return { run: mine.outcome, feedback: { ok: false, kind: "rows", message } };
  }
  if (feedback.ok && task.inTransaction && !inOneTransaction(kinds)) {
    const message = "The changes are right, but they aren't in one transaction. Put BEGIN before them and COMMIT after, so a failure halfway keeps none of them.";
    return { run: mine.outcome, feedback: { ok: false, kind: "kind", message } };
  }
  if (feedback.ok && task.returns) {
    if (!mine.outcome.result.columns.length) {
      const message = "The rows changed the way they should, but the statement hands nothing back. Add RETURNING with the columns the task asks for.";
      return { run: mine.outcome, feedback: { ok: false, kind: "columns", message } };
    }
    return { run: mine.outcome, feedback: compareResults(want.outcome.result, mine.outcome.result, { ordered: task.ordered }) };
  }
  const cols = want.after.result.columns;
  // A verify that ends in relation_kind asks for a view or a materialized view: a table with the right rows is the wrong kind.
  if (!feedback.ok && cols.at(-1) === "relation_kind") {
    const made = mine.after.result.rows[0]?.at(-1);
    const asked = want.after.result.rows[0]?.at(-1);
    if (made && asked && made !== asked) {
      const named = cols.indexOf("relation_name");
      const name = (named >= 0 ? want.after.result.rows[0]?.[named] : /relname = '([^']+)'/.exec(task.verify ?? "")?.[1]) ?? "it";
      const message = `Your statement made ${name} a ${made}; the task asks for a ${asked}.`;
      return { run: mine.outcome, feedback: { ok: false, kind: "kind", message } };
    }
  }
  if (!feedback.ok && cols[0] === "reads_whole_table") return { run: mine.outcome, feedback: planFeedback(want.after.result.rows[0] ?? [], mine.after.result.rows[0] ?? []) };
  if (!feedback.ok && feedback.kind === "rows") {
    const missing = minus(want.after.result.rows, mine.after.result.rows).length;
    const extra = minus(mine.after.result.rows, want.after.result.rows).length;
    // describeTable has one row per column, describeIndexes one per index and describeRelations one per table.
    const probe = cols[0] === "probe" && cols.includes("outcome");
    const [unit, units] = cols[0] === "column_name" && (cols.includes("rules") || cols.includes("type")) ? ["column", "columns"] : cols[0] === "keys" && cols.includes("is_unique") ? ["index", "indexes"] : cols[0] === "name" && cols.includes("links") ? ["table", "tables"] : probe ? ["test write", "test writes"] : ["row", "rows"];
    const look = probe ? "come out" : "look";
    const count = (n: number) => `${n} ${n === 1 ? unit : units}`;
    const parts = [missing ? `${count(missing)} missing` : "", extra ? `${count(extra)} that shouldn't be there` : ""].filter(Boolean);
    if (probe) feedback.labels = ["Should come out", "Came out"];
    feedback.message = missing === extra
      ? `After your statement, ${count(missing)} ${missing === 1 ? "doesn't" : "don't"} ${look} the way ${missing === 1 ? "it" : "they"} should.`
      : `After your statement, the check finds ${parts.join(" and ")}.`;
  }
  return { run: mine.outcome, feedback };
}

/** One BEGIN, its COMMIT after it, and every statement that can write in between: the changes are kept together or not at all. */
function inOneTransaction(kinds: string[]): boolean {
  const begins = kinds.flatMap((k, i) => (k === "BEGIN" || k === "START" ? [i] : []));
  if (begins.length !== 1) return false;
  const begin = begins[0]!;
  const commit = kinds.findIndex((k, i) => i > begin && (k === "COMMIT" || k === "END"));
  if (commit < 0) return false;
  return kinds.every((k, i) => (i > begin && i < commit) || k === "SELECT" || hasTransactionControl([k]));
}

/** The tables a plan reads whole. */
function wholeTableScans(plan: Json): string[] {
  const found = new Set<string>();
  const visit = (n: Json) => {
    if (n["Node Type"] === "Seq Scan") found.add(String(n["Relation Name"]));
    for (const c of n.Plans ?? []) visit(c);
  };
  visit(plan);
  return [...found];
}

/** What a planShape row says is still wrong with the learner's plan, against the solution's. */
function planFeedback(want: unknown[], mine: unknown[]): Feedback {
  const [wantScan, wantIndex, wantSort, wantLead] = want;
  const [scan, index, sort, lead] = mine;
  const parts = [
    scan && !wantScan ? "still reads a whole table" : "",
    !scan && wantScan ? "no longer reads the whole table it should" : "",
    !index && wantIndex ? "doesn't use an index" : "",
    index && !wantIndex ? "uses an index it shouldn't" : "",
    index && wantIndex && lead && wantLead && lead !== wantLead ? `uses an index that starts with ${String(lead)} instead of ${String(wantLead)}` : "",
    sort && !wantSort ? "still sorts the rows" : "",
    !sort && wantSort ? "doesn't sort the rows" : "",
  ].filter(Boolean);
  return { ok: false, kind: "plan", message: `After your statement, the query's plan ${parts.join(" and ")}.` };
}

/** The last statement, with string literals and comments taken out, so words inside them don't count. */
function lastCode(sql: string): string {
  const last = splitStatements(sql).at(-1)?.text ?? "";
  return last.replace(/'(?:[^']|'')*'/g, "''").replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
}
const LIMIT = /\b(?:LIMIT|FETCH\s+(?:FIRST|NEXT))\b/i;
const limitsWithoutSorting = (sql: string) => LIMIT.test(lastCode(sql)) && !/\bORDER\s+BY\b/i.test(lastCode(sql));
const sortsThenLimits = (sql: string) => new RegExp(`\\bORDER\\s+BY\\b[\\s\\S]*${LIMIT.source}`, "i").test(lastCode(sql));

/** What a missing plan node means, where there's a plain way to say it. */
const PLAN_HAS_WHY: Record<string, string> = { LockRows: "nothing is locked" };

/** The task's required construct, when the learner's SQL (strings and comments aside) doesn't have it: the sentence that says why. */
function missingConstruct(task: SqlTask, input: string): string | null {
  if (!task.requires || new RegExp(task.requires.sql, "i").test(codeOnly(input))) return null;
  const why = task.requires.why;
  return `The rows are right, but ${why[0]!.toLowerCase()}${why.slice(1)}`;
}

/** Every node type in a plan. */
function planNodes(plan: Json): string[] {
  const out: string[] = [];
  const visit = (n: Json) => {
    out.push(String(n["Node Type"]));
    for (const c of n.Plans ?? []) visit(c);
  };
  visit(plan);
  return out;
}
