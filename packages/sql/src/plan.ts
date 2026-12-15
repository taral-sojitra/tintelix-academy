import type { Db } from "./db";
import { resetSequences, splitStatements } from "./run";

/** One node of a query plan, as the plan scene draws it (LLD §13). */
export interface PlanTreeNode {
  /** Postgres's node type, such as "Seq Scan" or "Hash Join". */
  type: string;
  /** The node's line as EXPLAIN prints it: "Seq Scan on orders o", "Index Scan using pv_at on page_views". */
  label: string;
  /** Its condition or key, as EXPLAIN prints it: "Filter: (price > '1000'::numeric)". */
  detail?: string;
  /** The rows the planner expected. */
  est: number;
  /** With ANALYZE: the rows it really returned, per loop, and how many times it ran. */
  actual?: number;
  loops?: number;
  /** With ANALYZE: rows a filter read and threw away. */
  removed?: number;
  children: PlanTreeNode[];
}

export type Json = Record<string, unknown> & { Plans?: Json[] };

const CONDITIONS = ["Index Cond", "Hash Cond", "Merge Cond", "Join Filter", "Filter", "Recheck Cond"];
const KEYS = ["Sort Key", "Group Key"];
const STRATEGY: Record<string, string> = { Hashed: "HashAggregate", Sorted: "GroupAggregate", Mixed: "MixedAggregate" };

function label(n: Json): string {
  const node = String(n["Node Type"]);
  const join = n["Join Type"] as string | undefined;
  // EXPLAIN prints the join type inside the name: Hash Left Join, Nested Loop Anti Join.
  const type = join && join !== "Inner" ? (node === "Nested Loop" ? `Nested Loop ${join} Join` : node.replace(/ Join$/, ` ${join} Join`)) : node;
  const relation = n["Relation Name"] as string | undefined;
  const alias = n.Alias as string | undefined;
  const on = relation ? ` on ${relation}${alias && alias !== relation ? ` ${alias}` : ""}` : "";
  if (type === "ModifyTable") return `${String(n.Operation)}${on}`;
  if (type === "Aggregate" && STRATEGY[String(n.Strategy)]) return STRATEGY[String(n.Strategy)]!;
  const index = n["Index Name"] as string | undefined;
  const name = n["Scan Direction"] === "Backward" ? `${type} Backward` : type;
  if (index && relation) return `${name} using ${index}${on}`;
  if (index) return `${name} on ${index}`;
  // Scans of something other than a table print what they read: the CTE, the function, or the subquery's alias.
  const read = (n["CTE Name"] ?? n["Function Name"]) as string | undefined;
  if (read) return `${name} on ${read}${alias && alias !== read ? ` ${alias}` : ""}`;
  if (node === "Subquery Scan" && alias) return `${name} on ${alias}`;
  return `${name}${on}`;
}

function detail(n: Json): string | undefined {
  const conds = CONDITIONS.filter((k) => typeof n[k] === "string");
  if (conds.length) return conds.map((k) => `${k}: ${String(n[k])}`).join(" · ");
  const key = KEYS.find((k) => Array.isArray(n[k]));
  return key ? `${key}: ${(n[key] as string[]).join(", ")}` : undefined;
}

/** Maps EXPLAIN (FORMAT JSON)'s Plan to the tree the plan scene draws. */
export function planTree(n: Json): PlanTreeNode {
  const node: PlanTreeNode = { type: String(n["Node Type"]), label: label(n), est: Number(n["Plan Rows"] ?? 0), children: [] };
  const d = detail(n);
  if (d) node.detail = d;
  if (n["Actual Rows"] !== undefined) {
    node.actual = Number(n["Actual Rows"]);
    node.loops = Number(n["Actual Loops"] ?? 1);
  }
  if (n["Rows Removed by Filter"] !== undefined) node.removed = Number(n["Rows Removed by Filter"]);
  node.children = (n.Plans ?? []).map(planTree);
  return node;
}

/**
 * The plan of a step's last statement, as Postgres's JSON. Every earlier statement of the step runs first, after the
 * prelude, so a step that builds an index and then queries explains the query. ANALYZE runs the query for real, so all
 * of it happens inside a rollback.
 */
export async function explainLast(db: Db, prelude: string, sql: string, analyze: boolean, params?: string[]): Promise<Json> {
  const parts = splitStatements(sql);
  const last = parts.pop()!;
  await resetSequences(db);
  await db.exec("BEGIN");
  try {
    if (prelude) await db.exec(prelude);
    for (const p of parts) await db.exec(p.text);
    const raw = (await db.query(`EXPLAIN (${analyze ? "ANALYZE, BUFFERS, " : ""}FORMAT JSON) ${last.text}`, params)).rows[0]![0];
    const json = (typeof raw === "string" ? JSON.parse(raw) : raw) as { Plan: Json }[];
    return json[0]!.Plan;
  } finally {
    await db.exec("ROLLBACK");
  }
}
