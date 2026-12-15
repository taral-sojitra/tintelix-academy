/** What the Tintelix Shop holds, for the dataset card. Kept apart from the seed so the page can show it without loading Postgres. */

export interface ShopTable {
  name: string;
  blurb: string;
  columns: { name: string; type: string; note?: string }[];
}

export const SHOP_TABLES: ShopTable[] = [
  {
    name: "customers",
    blurb: "People who signed up. Some have never ordered, some never told us their city.",
    columns: [
      { name: "id", type: "integer", note: "primary key" },
      { name: "name", type: "text" },
      { name: "email", type: "text", note: "unique" },
      { name: "city", type: "text", note: "can be NULL" },
      { name: "country", type: "text" },
      { name: "signed_up", type: "date" },
    ],
  },
  {
    name: "products",
    blurb: "What the shop sells, in four categories. Prices in rupees.",
    columns: [
      { name: "id", type: "integer", note: "primary key" },
      { name: "name", type: "text" },
      { name: "category", type: "text" },
      { name: "price", type: "numeric(10,2)" },
      { name: "stock", type: "integer" },
    ],
  },
  {
    name: "orders",
    blurb: "One row per order. The total is the sum of the order's lines.",
    columns: [
      { name: "id", type: "integer", note: "primary key" },
      { name: "customer_id", type: "integer", note: "→ customers.id" },
      { name: "ordered_at", type: "date" },
      { name: "status", type: "text", note: "placed, shipped, delivered or cancelled" },
      { name: "total", type: "numeric(10,2)" },
      { name: "coupon", type: "text", note: "usually NULL" },
    ],
  },
  {
    name: "order_items",
    blurb: "The lines of each order: which product, how many, at what price.",
    columns: [
      { name: "order_id", type: "integer", note: "→ orders.id" },
      { name: "product_id", type: "integer", note: "→ products.id" },
      { name: "quantity", type: "integer" },
      { name: "unit_price", type: "numeric(10,2)" },
    ],
  },
  {
    name: "staff",
    blurb: "The people who run the shop, each with a manager except the founder.",
    columns: [
      { name: "id", type: "integer", note: "primary key" },
      { name: "name", type: "text" },
      { name: "role", type: "text" },
      { name: "manager_id", type: "integer", note: "→ staff.id, NULL for the founder" },
    ],
  },
];

const quote = (s: string) => `'${s.replace(/'/g, "''")}'`;

/**
 * A verify query for define tasks: each column's name, type, NOT NULL and the kinds of constraint on it
 * (p primary key, u unique, f foreign key, c check), so rules compare equal however they're written.
 */
export function describeTable(table: string): string {
  return `SELECT a.attname::text AS column_name, format_type(a.atttypid, a.atttypmod) AS type, a.attnotnull AS not_null,
  coalesce((SELECT string_agg(c.contype::text, '' ORDER BY c.contype::text) FROM pg_constraint c
            WHERE c.conrelid = a.attrelid AND a.attnum = ANY (c.conkey) AND c.contype <> 'n'), '') AS rules
FROM pg_attribute a
WHERE a.attrelid = to_regclass(quote_ident(${quote(table)})) AND a.attnum > 0 AND NOT a.attisdropped
ORDER BY a.attnum`;
}

/**
 * A verify query for index tasks judged by the plan: whether Postgres, planning \`sql\` after the learner's statement,
 * reads a whole table, uses an index, sorts, and which column the index it uses starts with. Any index that serves the
 * query the same way gives the same shape, whatever it's called and whatever follows its first column. A plan that can't be made reads as all false.
 */
export function planShape(sql: string): string {
  return `CREATE TEMP TABLE plan_out (plan jsonb);
DO $plan$
DECLARE j json;
BEGIN
  EXECUTE 'EXPLAIN (FORMAT JSON) ' || ${quote(sql)} INTO j;
  INSERT INTO plan_out VALUES (j::jsonb);
EXCEPTION WHEN others THEN
  INSERT INTO plan_out VALUES ('[]'::jsonb);
END $plan$;
SELECT jsonb_path_exists(plan, '$.** ? (@."Node Type" == "Seq Scan")') AS reads_whole_table,
       jsonb_path_exists(plan, '$.** ? (exists (@."Index Name"))') AS uses_an_index,
       jsonb_path_exists(plan, '$.** ? (@."Node Type" == "Sort")') AS sorts,
       (SELECT string_agg(DISTINCT a.attname::text, ', ')
          FROM jsonb_path_query(plan, '$.**."Index Name"') AS used(name)
          JOIN pg_class c ON c.relname = used.name #>> '{}'
          JOIN pg_index i ON i.indexrelid = c.oid
          JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]) AS index_starts_with
FROM plan_out`;
}

/** A verify query for tasks about types: each column's name and type, in order. Keys and NOT NULL don't count. */
export function describeColumns(table: string): string {
  return `SELECT a.attname::text AS column_name, format_type(a.atttypid, a.atttypmod) AS type
FROM pg_attribute a
WHERE a.attrelid = to_regclass(quote_ident(${quote(table)})) AND a.attnum > 0 AND NOT a.attisdropped
ORDER BY a.attnum`;
}

/**
 * A verify query for index tasks: each index other than the primary key, as its keys (columns or expressions, in
 * order), whether it's UNIQUE and whether it's partial. Names don't matter.
 */
export function describeIndexes(table: string): string {
  return `SELECT string_agg(pg_get_indexdef(i.indexrelid, k.n, true), ', ' ORDER BY k.n) AS keys,
       i.indisunique AS is_unique, i.indpred IS NOT NULL AS partial
FROM pg_index i, generate_series(1, i.indnkeyatts::int) AS k(n)
WHERE i.indrelid = to_regclass(quote_ident(${quote(table)})) AND NOT i.indisprimary
GROUP BY i.indexrelid, i.indisunique, i.indpred IS NOT NULL`;
}

/** A verify query for drop tasks: the tables and views that exist, and how many links each has to other tables. */
export function describeRelations(): string {
  return `SELECT c.relname::text AS name, c.relkind::text AS kind,
       (SELECT count(*) FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype = 'f') AS links
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'v', 'm')`;
}

/**
 * A verify query for tasks that ask for a table, a view or a materialized view: its rows, each with relation_kind
 * ('table', 'view' or 'materialized view'). The checker names the kind when the rows are right but the kind isn't.
 */
export function rowsAndKind(name: string, columns: string[]): string {
  const kind = `(SELECT CASE relkind WHEN 'v' THEN 'view' WHEN 'm' THEN 'materialized view' ELSE 'table' END FROM pg_class WHERE relname = ${quote(name)})`;
  return `SELECT ${columns.join(", ")}, ${quote(name)} AS relation_name, ${kind} AS relation_kind\nFROM ${name}`;
}

/** How a refused probe reads, by SQLSTATE. */
const REFUSED = `CASE SQLSTATE WHEN '23502' THEN 'refused: not null' WHEN '23505' THEN 'refused: unique' WHEN '23514' THEN 'refused: check'
  WHEN '23503' THEN 'refused: foreign key' WHEN '23001' THEN 'refused: foreign key' WHEN '21000' THEN 'error: more than one row'
  WHEN '42P01' THEN 'no table' WHEN '42703' THEN 'no column' ELSE 'error ' || SQLSTATE END`;

/**
 * A verify query for tasks that define rules: it tries each labelled write after the learner's statement and returns
 * (probe, outcome) in order. A write reads "done" or why it was refused; a SELECT reads its first value as text, or NULL.
 * Each probe runs in its own sub-block, so a refusal undoes only that write and the rest still run. Rules then compare
 * by what they do, however they're written.
 */
export function probeWrites(probes: { label: string; sql: string }[]): string {
  const blocks = probes.map(({ label, sql }, i) => {
    const n = i + 1;
    const reads = /^\s*SELECT\b/i.test(sql) || (/^\s*WITH\b/i.test(sql) && !/\b(INSERT|UPDATE|DELETE|MERGE)\b/i.test(sql));
    const run = reads
      ? `INSERT INTO probe_out SELECT ${n}, ${quote(label)}, coalesce((${sql})::text, 'NULL');`
      : `${sql};\n    INSERT INTO probe_out VALUES (${n}, ${quote(label)}, 'done');`;
    return `  BEGIN\n    ${run}\n  EXCEPTION WHEN others THEN\n    INSERT INTO probe_out VALUES (${n}, ${quote(label)}, ${REFUSED});\n  END;`;
  });
  return `CREATE TEMP TABLE probe_out (n integer, probe text, outcome text);
DO $probe$
BEGIN
${blocks.join("\n")}
END $probe$;
SELECT probe, outcome FROM probe_out ORDER BY n`;
}
