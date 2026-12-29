import { sqlLessons } from "../index";

const lesson = (id: string) => sqlLessons.find((l) => l.id === id)!;
const step = (id: string, s: string) => lesson(id).walk.find((x) => x.id === s)!;

describe("SQL lesson slips the Practice content check found", () => {
  it("doesn't call a grouped-column test in HAVING wasted work: Postgres often moves it to WHERE itself", () => {
    const mistake = lesson("sql-having").mistake;
    expect(mistake).not.toContain("The reverse is a waste");
    expect(mistake).toContain("Postgres often moves it there for you; other databases may not.");
  });

  it("finds repeated emails only in a table with no UNIQUE rule, as the shop's customers.email is unique", () => {
    expect(step("sql-having", "duplicates").body).toContain("In a table with no UNIQUE rule, the same query finds two accounts sharing an email.");
  });

  it("breaks the tie with a second sort column, as the step's title promises", () => {
    expect(step("sql-order-by", "tiebreak").sql).toMatch(/ORDER BY price, name$/);
  });
  it("says what a view and an index are when the drop-table lesson makes them, before their own lessons", () => {
    const coupons = step("sql-drop-table", "coupons");
    expect(coupons.body).toContain("an index (a sorted lookup kept beside the table)");
    expect(coupons.body).toContain("a view (a saved query)");
    // The insert lesson's common mistake: name the columns.
    expect(coupons.change).toContain("INSERT INTO coupons (code, percent_off) VALUES");
  });

  it("says in the walkthrough what the common-mistake panel says about rules and about checking an UPDATE", () => {
    expect(step("sql-constraints", "rules").body).toContain("A rule on the table catches every write: from the app, an import or a script.");
    expect(step("sql-update", "no-where").body).toContain("Before a real UPDATE, run a SELECT with the same WHERE to see which rows it reaches.");
  });

  it("says TRUNCATE empties the table at once, not that it skips checks the table's rules make", () => {
    const body = step("sql-truncate", "empty").body;
    expect(body).toContain("It doesn't go through the rows one by one");
    // Said once: two sentences running both said "at once".
    expect(body.split("at once").length - 1).toBe(1);
  });

  it("says on the gone step that a DELETE matching nothing isn't an error", () => {
    expect(step("sql-delete", "gone").body).toContain("A DELETE whose WHERE matches nothing removes 0 rows, with no error.");
  });

  it("says a new NOT NULL column needs a DEFAULT, not every new column", () => {
    expect(step("sql-alter-table", "not-null-no-default").summary).toContain("A new NOT NULL column needs a DEFAULT, or has to be filled before it's made NOT NULL.");
  });

  it("adds the books to an order that's still placed, not a cancelled one", () => {
    const s = step("sql-insert", "insert-select");
    expect(s.sql).toContain("SELECT 26, id, 1, price");
    expect(s.body + s.summary).not.toContain("order 59");
  });

  it("doesn't give away the next prediction's 8 orders in the comma-list step", () => {
    expect(step("sql-many-to-many", "comma-list").summary).not.toContain("8 orders");
  });

  it("builds the CONCURRENTLY index under a name the step before hasn't taken, on the same column the body names", () => {
    const sql = step("sql-live-schema", "concurrently").sql;
    expect(sql).not.toContain("products_category ON");
    expect(sql).toContain("ON products (category)");
  });

  it("says where the views lesson's 61st order comes from", () => {
    expect(step("sql-views", "same-join").body).toContain("one more came in on 29 October");
  });
});
