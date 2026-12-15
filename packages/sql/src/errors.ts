/** Postgres error codes turned into plain words. Unknown codes pass Postgres's own message through. */

const quoted = (message: string, n = 0): string => [...message.matchAll(/"([^"]*)"/g)][n]?.[1] ?? "";

const RULES: Record<string, (message: string, detail?: string) => string> = {
  "42601": (m) => {
    const near = quoted(m);
    const sides = /each (UNION|INTERSECT|EXCEPT) query must have the same number of columns/i.exec(m);
    if (sides) return `Both sides of ${sides[1]!.toUpperCase()} must return the same number of columns.`;
    if (/at end of input/.test(m)) return "There's a typo: the query stops before it's finished. Is something missing at the end?";
    return `There's a typo near ${near || "that point"}: Postgres couldn't read the query from there.`;
  },
  // Postgres quotes a plain name ("nmae") but not a qualified one (c.manager_id).
  "42703": (m) => `There's no column called ${quoted(m) || /column (\S+) does not exist/.exec(m)?.[1] || "that"}. Check the spelling against the dataset card.`,
  "42P01": (m) => `There's no table called ${quoted(m)}. Check the spelling against the dataset card.`,
  "42803": (m) =>
    /not allowed in WHERE/i.test(m)
      ? "Summaries like count(*) can't go in WHERE, because WHERE runs before rows are grouped. Test them in HAVING."
      : `Every column in SELECT must be in GROUP BY or inside a summary like SUM. ${quoted(m)} is neither.`,
  "42P20": (m) => {
    const where = /not allowed in (WHERE|HAVING|GROUP BY|JOIN conditions)/i.exec(m)?.[1];
    // Other 42P20s are about a window's frame or nesting, not where it sits: Postgres's own words fit those.
    if (!where) return `Postgres says: ${m}`;
    const clause = /^JOIN/i.test(where) ? "a join's ON condition" : where.toUpperCase();
    return `Window functions can't go in ${clause}, because they're worked out after it. Number the rows in a WITH step, then filter in the main query.`;
  },
  "42P18": (m) => {
    const p = /parameter (\$\d+)/.exec(m)?.[1] ?? "$1";
    return `Postgres can't tell what type ${p} is here. Add a cast, like ${p}::text or ${p}::int.`;
  },
  "08P01": (m) => {
    const sent = Number(/supplies (\d+) parameters?/.exec(m)?.[1]);
    const needs = Number(/requires (\d+)/.exec(m)?.[1]);
    if (!sent || !needs) return `Postgres says: ${m}`;
    const list = Array.from({ length: sent }, (_, i) => `$${i + 1}`);
    const named = list.length === 1 ? list[0] : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;
    return `This query uses $${needs}, but only ${named} ${sent === 1 ? "is" : "are"} sent with it.`;
  },
  "42702": (m) => `${quoted(m)} is in more than one table here. Say which one you mean, like o.id or c.id.`,
  "42883": (m) => `Postgres has no function or operator that fits here (${m}). The types may not match: text and numbers don't mix.`,
  "42704": (m) => (/^type /.test(m) ? `There's no type called ${quoted(m)}. Common ones: integer, numeric(10,2), text, date, boolean.` : `Postgres says: ${m}`),
  "42P07": (m) => `There's already a table called ${quoted(m)}.`,
  "42701": (m) => `There's already a column called ${quoted(m)}.`,
  "22012": () => "The query divided by zero. Postgres stops rather than guess.",
  "22P02": (m) => `${m.split(": ").pop()?.replace(/"/g, "") ?? "That value"} isn't a valid value for that column's type.`,
  "23505": (m) => `That would put a duplicate where values must be unique (${quoted(m)}).`,
  "23502": (m) =>
    /contains null values/.test(m)
      ? `${quoted(m)} can't be NOT NULL while rows in ${quoted(m, 1)} have NULL in it. A new column needs a DEFAULT; a column that's already there needs its NULLs filled with an UPDATE first.`
      : `${quoted(m)} can't be empty (NULL) in ${quoted(m, 1)}.`,
  "23503": (m) =>
    /^update or delete on/i.test(m)
      ? `Rows in ${quoted(m, 2)} still point at those ${quoted(m)} rows, so Postgres won't remove them or change their key: the links would point at nothing.`
      : `That ${quoted(m)} row would point at a row that doesn't exist (${quoted(m, 1)}).`,
  // 25001 also covers SET TRANSACTION sent too late or in a subtransaction, where "send it outside BEGIN" would be wrong advice.
  "25001": (m) => {
    const what = /^(.+?) cannot run inside a transaction block/.exec(m)?.[1];
    if (!what) return `Postgres says: ${m}`;
    return `${what} can't run inside a transaction block, and every run here is inside one. On a real database, send it on its own, outside BEGIN … COMMIT.`;
  },
  "55000": (m) => {
    const view = /cannot refresh materialized view "(?:[^".]+\.)?([^"]+)" concurrently/.exec(m)?.[1];
    return view
      ? `${view} can't be refreshed CONCURRENTLY: that needs a unique index on the materialized view. Use a plain REFRESH, or add the index first.`
      : `Postgres says: ${m}`;
  },
  "23514": (m) =>
    /is violated by some row/.test(m)
      ? `Some rows in ${quoted(m, 1)} break that rule, so it can't be added. Rows already there, or a new column's DEFAULT, may be what breaks it: find them with a SELECT, then fix them or change the rule.`
      : `That value breaks a rule on the table (${quoted(m, 1) || quoted(m)}).`,
  "2BP01": (m, detail) => {
    const what = /drop (?:table|view) (\S+)/.exec(m)?.[1] ?? "this table";
    const why = detail?.split("\n")[0]?.trim();
    return `Other things depend on ${what}${why ? ` (${why})` : ""}. Add CASCADE to drop them too, or drop them first.`;
  },
  "0A000": (m, detail) => {
    if (!/cannot truncate a table referenced/.test(m)) return `Postgres says: ${m}`;
    const [, from, to] = /Table "(.+?)" references "(.+?)"/.exec(detail ?? "") ?? [];
    return from && to
      ? `${from} points at ${to}, so ${to} can't be emptied on its own. Empty both in the same TRUNCATE, or add CASCADE.`
      : "Another table points at this one. Empty both in the same TRUNCATE, or add CASCADE.";
  },
  "21000": () => "A subquery returned more than one row where only one fits.",
  "42P10": (m) =>
    /ON CONFLICT/i.test(m)
      ? "ON CONFLICT needs a unique key or primary key on exactly the columns in its brackets, and this table has none there."
      : "ORDER BY in a SELECT DISTINCT must use columns from the SELECT list.",
};

export function plainError(code: string | undefined, message: string, detail?: string): string {
  const rule = code ? RULES[code] : undefined;
  return rule ? rule(message, detail) : `Postgres says: ${message}`;
}
