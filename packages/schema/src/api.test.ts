import { describe, expect, it } from "vitest";
import { ApiLesson, ApiTask, type ApiStep } from "./api";

const steps = (): ApiStep[] => [
  { id: "intro", tag: "concept", title: "The app asks the API", body: "A fixed list of requests.", summary: "The endpoint list." },
  { id: "all", tag: "request", title: "Every product", body: "One request.", request: "GET /v1/products", expect: { status: 200, items: 15 }, summary: "15 products." },
  { id: "guess", tag: "predict", title: "How many?", body: "Guess first.", request: "GET /v1/customers/3/orders", expect: { status: 200, items: 7 }, predict: { ask: "How many orders?", options: ["0", "7", "60"], answer: 1, of: "items", why: "Only Kabir's." }, summary: "Seven orders." },
  { id: "missing", tag: "watch-out", title: "Not there", body: "A 404.", request: "GET /v1/products/99", expect: { status: 404, json: [{ pointer: "/detail", equals: "No product has id 99." }] }, summary: "A 404." },
  { id: "typo", tag: "request", title: "A lowercase method", body: "Capitals.", request: "get /v1/products", expect: { error: "capitals" }, summary: "A parse error." },
  { id: "books", tag: "pattern", title: "Only the books", body: "Ask for less.", request: "GET /v1/products?category=Books", expect: { status: 200, items: 3 }, app: null, summary: "3 books." },
];

const lesson = (over: Record<string, unknown> = {}) => ({
  id: "api-example",
  home: "apis",
  slug: "example",
  topic: "Example",
  title: "A hook",
  promise: "You will see it.",
  minutes: 8,
  level: 1,
  syntax: { code: "GET /v1/products", notes: [] },
  mistake: "None.",
  tasks: Array.from({ length: 3 }, (_, i) => ({ id: `t${i}`, prompt: "Do it.", starter: "GET /v1/products/1", hint: "Hint.", solution: "GET /v1/products/2" })),
  buildsOn: [],
  cheatsheet: [{ heading: "H", text: ["T"] }],
  walk: steps(),
  ...over,
});

const problems = (l: unknown) => (ApiLesson.safeParse(l).error?.issues ?? []).map((i) => i.message);
const withStep = (i: number, change: Record<string, unknown>) => {
  const walk = steps();
  walk[i] = { ...walk[i]!, ...change } as ApiStep;
  return lesson({ walk });
};

describe("ApiLesson", () => {
  it("accepts a sound lesson", () => {
    expect(problems(lesson())).toEqual([]);
  });

  it("takes a recorded exchange in place of a request", () => {
    const recorded = { recorded: { request: "GET https://auth.tintelix.app/authorize", response: "HTTP/1.1 302 Found\nLocation: https://shop.tintelix.app/callback" } };
    const withStep = (step: Record<string, unknown>) => lesson({ walk: [{ id: "rec", tag: "request", title: "Recorded", body: "b", summary: "s", ...step }, ...lesson().walk.slice(1)] });
    expect(problems(withStep(recorded))).toEqual([]);
    expect(problems(withStep({ ...recorded, request: "GET /v1/products" })).join()).toContain("a recorded step has no request, expect or predict");
    expect(problems(withStep({ ...recorded, expect: { status: 302 } })).join()).toContain("a recorded step has no request, expect or predict");
    expect(problems(withStep({})).join()).toContain("a request step needs request");
  });

  it("takes the shop a lesson needs", () => {
    expect(ApiLesson.parse(lesson({ shop: { versioning: true } })).shop).toEqual({ versioning: true });
    expect(ApiLesson.parse(lesson({ shop: { apiKeys: true, oauth: true, cors: true } })).shop).toEqual({ apiKeys: true, oauth: true, cors: true });
    expect(ApiLesson.parse(lesson({ shop: { rateLimit: true, idempotency: true } })).shop).toEqual({ rateLimit: true, idempotency: true });
    expect(ApiLesson.parse(lesson()).shop).toBeUndefined();
    expect(problems(lesson({ shop: { versioning: "yes" } })).length).toBeGreaterThan(0);
  });

  it("keeps ids, home and the hook title in shape", () => {
    expect(problems(lesson({ id: "sql-example" })).length).toBeGreaterThan(0);
    expect(problems(lesson({ home: "sql" })).length).toBeGreaterThan(0);
    expect(problems(lesson({ title: "x".repeat(41) })).length).toBeGreaterThan(0);
  });

  it("wants 6 to 12 steps", () => {
    expect(problems(lesson({ walk: steps().slice(0, 5) }))).toContain("a walk has 6 to 12 steps");
  });

  it("starts with a concept or a request", () => {
    const walk = steps();
    walk.unshift(walk.splice(3, 1)[0]!);
    expect(problems(lesson({ walk }))).toContain("a walk starts with a concept or request step");
  });

  it("needs a predict step and a watch-out step", () => {
    expect(problems(withStep(2, { tag: "request", predict: undefined }))).toContain("a walk needs a predict step");
    expect(problems(withStep(3, { tag: "request" }))).toContain("a walk needs a watch-out step");
  });

  it("keeps step ids unique", () => {
    expect(problems(withStep(1, { id: "intro" }))).toContain("step id intro is used twice");
  });

  it("keeps requests off concept steps and on every other step", () => {
    expect(problems(withStep(0, { request: "GET /v1/products" }))).toContain("step intro: a concept step has no request");
    expect(problems(withStep(5, { request: undefined }))).toContain("step books: a pattern step needs request");
  });

  it("wants a request's status or its parse error", () => {
    expect(problems(withStep(1, { expect: { items: 15 } }))).toContain("step all: a step with a request needs expect.status or expect.error");
  });

  it("checks predictions", () => {
    expect(problems(withStep(2, { predict: undefined }))).toContain("step guess: a predict step needs predict");
    expect(problems(withStep(2, { predict: { ask: "?", options: ["a", "b"], answer: 2, of: "free", why: "." } }))).toContain("step guess: the answer must be one of the options");
  });

  it("keeps step titles short", () => {
    expect(problems(withStep(1, { title: "x".repeat(61) }))).toContain("step all: keep the title to 60 characters");
  });

  it("takes claims about the reply's headers", () => {
    const l = withStep(1, { expect: { status: 200, headers: { "Content-Type": "application/json" } } });
    expect(problems(l)).toEqual([]);
    expect(ApiLesson.parse(l).walk[1]!.expect!.headers).toEqual({ "Content-Type": "application/json" });
  });

  it("wants JSON pointers in RFC 6901 form", () => {
    expect(problems(withStep(3, { expect: { status: 404, json: [{ pointer: "detail", equals: "x" }] } })).length).toBeGreaterThan(0);
    expect(problems(withStep(3, { expect: { status: 404, json: [{ pointer: "", exists: true }] } }))).toEqual([]);
  });
});

describe("ApiTask", () => {
  it("takes request headers to send, reply headers to compare and a verify request", () => {
    const t = ApiTask.parse({ id: "pay", prompt: "Pay.", starter: "GET /v1/orders/1", hint: "H.", solution: "GET /v1/orders/1", sends: ["Idempotency-Key"], headers: ["Location"], verify: "GET /v1/orders/1" });
    expect([t.sends, t.headers, t.verify]).toEqual([["Idempotency-Key"], ["Location"], "GET /v1/orders/1"]);
    expect(ApiTask.safeParse({ id: "Bad Id", prompt: "P", starter: "S", hint: "H", solution: "S" }).success).toBe(false);
  });
});
