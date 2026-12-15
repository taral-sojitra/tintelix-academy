import { describe, expect, it } from "vitest";
import { plainError } from "./errors";

describe("plainError", () => {
  it("names the clause a window function landed in", () => {
    expect(plainError("42P20", "window functions are not allowed in HAVING")).toBe("Window functions can't go in HAVING, because they're worked out after it. Number the rows in a WITH step, then filter in the main query.");
    expect(plainError("42P20", "window functions are not allowed in WHERE")).toContain("can't go in WHERE");
  });

  it("names GROUP BY and a join's ON for window functions, and keeps Postgres's words for a frame mistake", () => {
    expect(plainError("42P20", "window functions are not allowed in GROUP BY")).toContain("can't go in GROUP BY");
    expect(plainError("42P20", "window functions are not allowed in JOIN conditions")).toContain("can't go in a join's ON condition");
    expect(plainError("42P20", "RANGE with offset PRECEDING/FOLLOWING requires exactly one ORDER BY column")).toBe("Postgres says: RANGE with offset PRECEDING/FOLLOWING requires exactly one ORDER BY column");
  });

  it("allows that a new column's own default can break a CHECK being added", () => {
    expect(plainError("23514", 'check constraint "x" of relation "products" is violated by some row')).toBe(
      "Some rows in products break that rule, so it can't be added. Rows already there, or a new column's DEFAULT, may be what breaks it: find them with a SELECT, then fix them or change the rule.",
    );
  });

  it("explains parameter mistakes plainly", () => {
    expect(plainError("42P18", "could not determine data type of parameter $1")).toBe("Postgres can't tell what type $1 is here. Add a cast, like $1::text or $1::int.");
    expect(plainError("08P01", 'bind message supplies 1 parameters, but prepared statement "" requires 2')).toBe("This query uses $2, but only $1 is sent with it.");
  });

  it("says a CONCURRENTLY refresh needs a unique index", () => {
    expect(plainError("55000", 'cannot refresh materialized view "public.category_sales" concurrently')).toBe(
      "category_sales can't be refreshed CONCURRENTLY: that needs a unique index on the materialized view. Use a plain REFRESH, or add the index first.",
    );
    expect(plainError("55000", "some other prerequisite")).toBe("Postgres says: some other prerequisite");
  });

  it("keeps Postgres's own words for a 25001 that isn't about running outside a transaction, such as SET TRANSACTION", () => {
    expect(plainError("25001", "SET TRANSACTION ISOLATION LEVEL must not be called in a subtransaction")).toBe("Postgres says: SET TRANSACTION ISOLATION LEVEL must not be called in a subtransaction");
  });

  it("says what can't run inside a transaction block, and that every run here is inside one", () => {
    expect(plainError("25001", "CREATE INDEX CONCURRENTLY cannot run inside a transaction block")).toBe(
      "CREATE INDEX CONCURRENTLY can't run inside a transaction block, and every run here is inside one. On a real database, send it on its own, outside BEGIN … COMMIT.",
    );
  });
  it("says the rows already there break a CHECK being added, not a value the learner wrote", () => {
    expect(plainError("23514", 'check constraint "products_stock_check" of relation "products" is violated by some row')).toBe(
      "Some rows in products break that rule, so it can't be added. Rows already there, or a new column's DEFAULT, may be what breaks it: find them with a SELECT, then fix them or change the rule.",
    );
  });
  it("explains ON CONFLICT on columns with no unique key, not DISTINCT", () => {
    expect(plainError("42P10", "there is no unique or exclusion constraint matching the ON CONFLICT specification")).toBe(
      "ON CONFLICT needs a unique key or primary key on exactly the columns in its brackets, and this table has none there.",
    );
  });
  it("still explains ORDER BY in a SELECT DISTINCT", () => {
    expect(plainError("42P10", "for SELECT DISTINCT, ORDER BY expressions must appear in select list")).toBe("ORDER BY in a SELECT DISTINCT must use columns from the SELECT list.");
  });
  it("explains a GROUP BY mistake in the LLD's words", () => {
    const m = plainError("42803", 'column "customers.name" must appear in the GROUP BY clause or be used in an aggregate function');
    expect(m).toContain("Every column in SELECT must be in GROUP BY or inside a summary like SUM");
    expect(m).toContain("customers.name");
  });
  it("sends a summary in WHERE to HAVING", () => {
    expect(plainError("42803", "aggregate functions are not allowed in WHERE")).toBe("Summaries like count(*) can't go in WHERE, because WHERE runs before rows are grouped. Test them in HAVING.");
  });
  it("sends a window function in WHERE to a WITH step", () => {
    expect(plainError("42P20", "window functions are not allowed in WHERE")).toBe("Window functions can't go in WHERE, because they're worked out after it. Number the rows in a WITH step, then filter in the main query.");
  });
  it("says which rows still point at the rows being deleted or having their key changed", () => {
    expect(plainError("23503", 'update or delete on table "orders" violates foreign key constraint "order_items_order_id_fkey" on table "order_items"'))
      .toBe("Rows in order_items still point at those orders rows, so Postgres won't remove them or change their key: the links would point at nothing.");
  });
  it("says a new row would point at nothing", () => {
    expect(plainError("23503", 'insert or update on table "orders" violates foreign key constraint "orders_customer_id_fkey"'))
      .toBe("That orders row would point at a row that doesn't exist (orders_customer_id_fkey).");
  });
  it("names the unknown type and suggests real ones", () => {
    expect(plainError("42704", 'type "strng" does not exist')).toBe("There's no type called strng. Common ones: integer, numeric(10,2), text, date, boolean.");
  });
  it("explains a required column with NULLs, new or already there", () => {
    expect(plainError("23502", 'column "points" of relation "customers" contains null values'))
      .toBe("points can't be NOT NULL while rows in customers have NULL in it. A new column needs a DEFAULT; a column that's already there needs its NULLs filled with an UPDATE first.");
  });
  it("names the unknown column", () => {
    expect(plainError("42703", 'column "nme" does not exist')).toBe("There's no column called nme. Check the spelling against the dataset card.");
  });
  it("names the unknown table", () => {
    expect(plainError("42P01", 'relation "custmers" does not exist')).toBe("There's no table called custmers. Check the spelling against the dataset card.");
  });
  it("names a qualified column that doesn't exist, which Postgres doesn't quote", () => {
    expect(plainError("42703", "column c.manager_id does not exist")).toBe("There's no column called c.manager_id. Check the spelling against the dataset card.");
  });

  it("says a set operation's sides must match, not that there's a typo", () => {
    for (const op of ["UNION", "INTERSECT", "EXCEPT"])
      expect(plainError("42601", `each ${op} query must have the same number of columns`)).toBe(`Both sides of ${op} must return the same number of columns.`);
  });

  it("points at a typo", () => {
    expect(plainError("42601", 'syntax error at or near "SELEC"')).toMatch(/^There's a typo near SELEC/);
  });
  it("tells you to say which table an ambiguous column is from", () => {
    expect(plainError("42702", 'column reference "id" is ambiguous')).toContain("o.id");
  });
  it("passes anything else through", () => {
    expect(plainError("XX000", "something odd")).toBe("Postgres says: something odd");
    expect(plainError(undefined, "no code")).toBe("Postgres says: no code");
  });
});
