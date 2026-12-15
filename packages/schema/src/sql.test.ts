import { describe, expect, it } from "vitest";
import { SqlLesson, SqlTask, type SqlStep } from "./sql";

const steps = (): SqlStep[] => [
  { id: "intro", tag: "concept", title: "The app asks", body: "Tables hold rows.", tables: ["products"], summary: "The products table." },
  { id: "all", tag: "query", title: "Every product", body: "One query.", sql: "SELECT name FROM products", expect: { rows: 15 }, summary: "15 names." },
  { id: "guess", tag: "predict", title: "How many?", body: "Guess first.", sql: "SELECT name FROM products WHERE price > 5000", expect: { rows: 1 }, predict: { ask: "How many rows?", options: ["0", "1", "2"], answer: 1, of: "rows", why: "Only the watch costs more." }, summary: "One row." },
  { id: "typo", tag: "watch-out", title: "A typo", body: "Errors, not empty.", sql: "SELECT nmae FROM products", expect: { error: "nmae" }, summary: "An error." },
  { id: "new", tag: "data-change", title: "A new product", body: "Data changes.", change: "INSERT INTO products (name, category, price, stock) VALUES ('Fan', 'Home', 1899, 30)", sql: "SELECT name FROM products", expect: { rows: 16 }, summary: "16 names." },
  { id: "only", tag: "pattern", title: "Only what you show", body: "Ask for less.", sql: "SELECT name FROM products WHERE category = 'Books'", expect: { rows: 3 }, summary: "3 books." },
];

const lesson = (over: Record<string, unknown> = {}) => ({
  id: "sql-example",
  home: "sql",
  slug: "example",
  topic: "Example",
  title: "A hook",
  promise: "You will see it.",
  minutes: 8,
  level: 1,
  syntax: { code: "SELECT 1;", notes: [] },
  mistake: "None.",
  tasks: Array.from({ length: 3 }, (_, i) => ({ id: `t${i}`, prompt: "Do it.", starter: "SELECT 1", hint: "Hint.", solution: "SELECT 2", ordered: false })),
  buildsOn: [],
  cheatsheet: [{ heading: "H", text: ["T"] }],
  walk: steps(),
  ...over,
});

const problems = (l: unknown) => (SqlLesson.safeParse(l).error?.issues ?? []).map((i) => i.message);
const withStep = (i: number, change: Record<string, unknown>) => {
  const walk = steps();
  walk[i] = { ...walk[i]!, ...change } as SqlStep;
  return lesson({ walk });
};

describe("SqlLesson walkthroughs", () => {
  it("accepts a sound walk", () => {
    expect(problems(lesson())).toEqual([]);
  });

  it("needs a walk: explain prose no longer stands in for one", () => {
    expect(SqlLesson.safeParse(lesson({ walk: undefined })).success).toBe(false);
    expect(SqlLesson.safeParse(lesson({ walk: undefined, explain: ["Prose."] })).success).toBe(false);
    expect("explain" in (SqlLesson.parse(lesson({ explain: ["Prose."] })) as object)).toBe(false);
  });

  it("checks each step's tag against what it carries", () => {
    expect(problems(withStep(0, { sql: "SELECT 1" }))).toContain("step intro: a concept step has no sql");
    expect(problems(withStep(1, { sql: undefined }))).toContain("step all: a query step needs sql");
    expect(problems(withStep(1, { expect: {} }))).toContain("step all: a step with sql needs expect.rows or expect.error");
    expect(problems(withStep(2, { predict: undefined }))).toContain("step guess: a predict step needs predict");
    expect(problems(withStep(2, { predict: { ask: "?", options: ["a", "b"], answer: 2, of: "free", why: "." } }))).toContain("step guess: the answer must be one of the options");
    expect(problems(withStep(4, { change: undefined }))).toContain("step new: a data-change step needs change");
  });

  it("keeps a walk to 6–12 steps that start with a concept or query and include a prediction and a trap", () => {
    expect(problems(lesson({ walk: steps().slice(0, 5) }))).toContain("a walk has 6 to 12 steps");
    expect(problems(lesson({ walk: [...steps(), ...steps().slice(1).map((s) => ({ ...s, id: `${s.id}2` })), { ...steps()[1]!, id: "x" }, { ...steps()[1]!, id: "y" }] }))).toContain("a walk has 6 to 12 steps");
    const [a, b, ...rest] = steps();
    expect(problems(lesson({ walk: [b!, a!, ...rest].map((s, i) => (i === 0 ? { ...steps()[2]! } : s)) }))).toContain("a walk starts with a concept or query step");
    expect(problems(lesson({ walk: steps().map((s) => (s.tag === "predict" ? { ...steps()[1]!, id: "p" } : s)) }))).toContain("a walk needs a predict step");
    expect(problems(lesson({ walk: steps().map((s) => (s.tag === "watch-out" ? { ...steps()[1]!, id: "w" } : s)) }))).toContain("a walk needs a watch-out step");
    expect(problems(withStep(5, { id: "all" }))).toContain("step id all is used twice");
  });

  it("takes a lanes scene with a statement in each lane, waits that point back, and no overlapping transactions", () => {
    const st = (lane: 0 | 1, sql: string, waitsFor?: number) => ({ lane, sql, note: "n", ...(waitsFor === undefined ? {} : { waitsFor }) });
    const lanes = (statements: object[]) => withStep(5, { scene: { kind: "lanes", names: ["Checkout", "Stock"], statements } });
    expect(problems(lanes([st(0, "SELECT 1"), st(1, "SELECT 2", 0)]))).toEqual([]);
    expect(problems(lanes([st(0, "SELECT 1"), st(0, "SELECT 2")]))).toContain("step only: a lanes scene needs a statement in each lane");
    expect(problems(lanes([st(0, "SELECT 1", 1), st(1, "SELECT 2")]))).toContain("step only: a lane statement waits for an earlier statement");
    expect(problems(lanes([st(0, "BEGIN"), st(1, "BEGIN"), st(0, "COMMIT"), st(1, "COMMIT")]))).toContain("step only: one lane can't begin while the other's transaction is open: this database has one connection");
  });

  it("takes a rewind scene that names an earlier step with sql", () => {
    const rule = (id: string) => `step ${id}: a rewind names an earlier step that has sql`;
    expect(problems(withStep(5, { scene: { kind: "rewind", of: "all" } }))).toEqual([]);
    expect(problems(withStep(1, { scene: { kind: "rewind", of: "all" } }))).toContain(rule("all"));
    expect(problems(withStep(1, { scene: { kind: "rewind", of: "only" } }))).toContain(rule("all"));
    expect(problems(withStep(5, { scene: { kind: "rewind", of: "nope" } }))).toContain(rule("only"));
    expect(problems(withStep(5, { scene: { kind: "rewind", of: "intro" } }))).toContain(rule("only"));
  });

  it("takes a form view", () => {
    expect(problems(lesson({ app: { kind: "form", url: "admin.tintelix.app/products/new", title: "Product saved", fields: { title: "name" } } }))).toEqual([]);
  });

  it("takes a report view, with a unit for its amounts, as the lesson's app or a step's", () => {
    const report = { kind: "report", url: "admin.tintelix.app/reports", title: "Orders by status", fields: { title: "status", amount: "orders" }, unit: "number" };
    expect(problems(lesson({ app: report }))).toEqual([]);
    expect(problems(withStep(1, { app: { ...report, unit: "rupees" } }))).toEqual([]);
    expect(problems(lesson({ app: { ...report, unit: "dollars" } }))).not.toEqual([]);
  });

  it("takes a requests scene with each: a follow-up query and the column it takes $1 from", () => {
    expect(problems(withStep(5, { scene: { kind: "requests", each: { sql: "SELECT name FROM customers WHERE id = $1", param: "customer_id" } }, expect: { rows: 3, requests: 4 } }))).toEqual([]);
  });

  it("takes params on a step, as strings", () => {
    expect(problems(withStep(5, { params: ["aarav.shah@example.com"] }))).toEqual([]);
  });

  it("takes a plan scene, and expect.plan only beside one", () => {
    expect(problems(withStep(5, { scene: { kind: "plan", analyze: true }, expect: { rows: 3, plan: "Seq Scan" } }))).toEqual([]);
    expect(problems(withStep(5, { expect: { rows: 3, plan: "Seq Scan" } }))).toContain("step only: expect.plan needs a plan scene");
  });

  it("takes a lesson setup and a meter scene, which needs expect.read", () => {
    expect(problems(lesson({ setup: "CREATE TABLE t (id int)" }))).toEqual([]);
    expect(problems(withStep(5, { scene: { kind: "meter" }, expect: { rows: 3, read: 15 } }))).toEqual([]);
    expect(problems(withStep(5, { scene: { kind: "meter" } }))).toContain("step only: a meter step needs expect.read");
  });

  it("keeps titles and callouts short, and callouts few", () => {
    expect(problems(withStep(1, { title: "x".repeat(61) }))).toContain("step all: keep the title to 60 characters");
    const callout = (text: string) => ({ on: { panel: "result", column: "name" }, text });
    expect(problems(withStep(1, { callouts: [callout("y".repeat(91))] }))).toContain("step all: keep each callout to 90 characters");
    expect(problems(withStep(1, { callouts: [callout("a"), callout("b"), callout("c"), callout("d")] }))).toContain("step all: at most 3 callouts");
  });
});

describe("SqlTask returns", () => {
  const task = { id: "t", prompt: "p", starter: "s", hint: "h", solution: "s", ordered: false, verify: "SELECT 1" };
  it("is allowed on a change task", () => {
    expect(SqlTask.safeParse({ ...task, kind: "change", returns: true }).success).toBe(true);
  });
  it("isn't allowed on a read or define task", () => {
    expect(SqlTask.safeParse({ ...task, returns: true }).success).toBe(false);
    expect(SqlTask.safeParse({ ...task, kind: "define", returns: true }).success).toBe(false);
  });
});

describe("SqlTask inTransaction", () => {
  const task = { id: "t", prompt: "p", starter: "s", hint: "h", solution: "s", ordered: false, verify: "SELECT 1" };
  it("is allowed on a change task only", () => {
    expect(SqlTask.safeParse({ ...task, kind: "change", inTransaction: true }).success).toBe(true);
    expect(SqlTask.safeParse({ ...task, kind: "define", inTransaction: true }).success).toBe(false);
  });
});

describe("SqlTask usesIndex", () => {
  const task = { id: "t", prompt: "p", starter: "s", hint: "h", solution: "s", ordered: false };
  it("is allowed on a read task only", () => {
    expect(SqlTask.safeParse({ ...task, usesIndex: true }).success).toBe(true);
    expect(SqlTask.safeParse({ ...task, kind: "change", verify: "SELECT 1", usesIndex: true }).success).toBe(false);
  });
});

describe("SqlTask params", () => {
  const task = { id: "t", prompt: "p", starter: "s", hint: "h", solution: "s", ordered: false };
  it("is a list of parameter sets, each at least one value", () => {
    expect(SqlTask.safeParse({ ...task, params: [["a"], ["b"]] }).success).toBe(true);
    expect(SqlTask.safeParse({ ...task, params: [[]] }).success).toBe(false);
  });
});

describe("step rules from the deferred list", () => {
  it("keeps transaction control out of a step's change, asks a plan scene for expect.plan, and gives a lanes step no tables", () => {
    expect(problems(withStep(1, { change: "UPDATE products SET stock = 0; COMMIT" }))).toContain("step all: a change can't hold BEGIN, COMMIT or ROLLBACK: it would escape the step's rollback");
    expect(problems(withStep(1, { scene: { kind: "plan", analyze: false } }))).toContain("step all: a plan scene needs expect.plan, the node the plan must show");
    const lanes = { kind: "lanes", names: ["A", "B"], statements: [{ lane: 0, sql: "SELECT 1", note: "n" }, { lane: 1, sql: "SELECT 2", note: "n" }] };
    expect(problems(withStep(1, { scene: lanes, tables: ["orders"] }))).toContain("step all: a lanes step shows its lanes, not tables");
  });
});

describe("SqlTask requires", () => {
  const task = { id: "t", prompt: "p", starter: "s", hint: "h", solution: "s", ordered: false };
  it("takes a pattern and the sentence that says why", () => {
    expect(SqlTask.safeParse({ ...task, requires: { sql: "\\bON\\s+CONFLICT\\b", why: "Use ON CONFLICT." } }).success).toBe(true);
    expect(SqlTask.safeParse({ ...task, requires: { sql: "(" , why: "Bad." } }).success).toBe(false);
  });
});

describe("SqlTask countsChanges", () => {
  const task = { id: "t", prompt: "p", starter: "s", hint: "h", solution: "s", ordered: false };
  it("is allowed on a change task only", () => {
    expect(SqlTask.safeParse({ ...task, kind: "change", verify: "SELECT 1", countsChanges: true }).success).toBe(true);
    expect(SqlTask.safeParse({ ...task, countsChanges: true }).success).toBe(false);
  });
});

describe("SqlTask planHas", () => {
  const task = { id: "t", prompt: "p", starter: "s", hint: "h", solution: "s", ordered: false };
  it("is allowed on a read task only", () => {
    expect(SqlTask.safeParse({ ...task, planHas: "LockRows" }).success).toBe(true);
    expect(SqlTask.safeParse({ ...task, kind: "define", verify: "SELECT 1", planHas: "LockRows" }).success).toBe(false);
  });
});
