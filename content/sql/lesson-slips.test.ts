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
});
