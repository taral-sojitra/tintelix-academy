import { z } from "zod";

/** One task in a SQL lesson. Read tasks compare results; change and define tasks compare a verify query run afterwards. */
export const SqlTask = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    prompt: z.string().min(1),
    starter: z.string().min(1),
    hint: z.string().min(1),
    solution: z.string().min(1),
    /** The query whose result is the answer, when it isn't the solution itself. */
    answer: z.string().optional(),
    ordered: z.boolean(),
    /** Column names the task asks for, in order; only then are names checked. */
    namedColumns: z.array(z.string()).optional(),
    /** Run after the learner's statement and after the solution; their results must match. */
    verify: z.string().optional(),
    kind: z.enum(["read", "change", "define"]).optional(),
    /** A change task whose statement must also hand back the solution's rows (its RETURNING). */
    returns: z.boolean().optional(),
    /** A change task whose statement must also change as many rows as the solution's: the app reads that count (0 changed means sold out). */
    countsChanges: z.boolean().optional(),
    /** A change task whose statements must run between BEGIN and COMMIT. */
    inTransaction: z.boolean().optional(),
    /** A read task whose query must be planned without reading a whole table: right rows from a Seq Scan are turned away. */
    usesIndex: z.boolean().optional(),
    /** A read task whose query's plan must contain this node, such as LockRows for FOR UPDATE: right rows without it are turned away. */
    planHas: z.string().min(1).optional(),
    /** A construct the task practises: once the result is right, the learner's SQL (strings and comments aside) must match this pattern, or the why is shown. */
    requires: z
      .object({
        sql: z.string().min(1).refine((p) => { try { new RegExp(p, "i"); return true; } catch { return false; } }, { message: "requires.sql is a regular expression" }),
        why: z.string().min(1),
      })
      .optional(),
    /** Parameter sets: the learner's query and the solution run once per set, with its values as $1, $2…, and must match each time. */
    params: z.array(z.array(z.string()).min(1)).min(1).optional(),
  })
  .refine((t) => (t.kind ?? "read") === "read" || !!t.verify, { message: "change and define tasks need a verify query" })
  .refine((t) => !t.returns || t.kind === "change", { message: "only a change task can check the rows its statement returns" })
  .refine((t) => !t.inTransaction || t.kind === "change", { message: "only a change task can ask for a transaction" })
  .refine((t) => !t.countsChanges || t.kind === "change", { message: "only a change task can count the rows it changes" })
  .refine((t) => !t.usesIndex || (t.kind ?? "read") === "read", { message: "only a read task can ask for an index" })
  .refine((t) => !t.planHas || (t.kind ?? "read") === "read", { message: "only a read task can ask for a plan node" });
export type SqlTask = z.infer<typeof SqlTask>;

/** What kind of moment a walkthrough step is (LLD §13). */
export const StepTag = z.enum(["concept", "query", "predict", "watch-out", "data-change", "pattern"]);
export type StepTag = z.infer<typeof StepTag>;

/** A numbered note pinned to a table, row or column in the Database or Result panel. */
export const SqlCallout = z.object({
  on: z.object({ panel: z.enum(["database", "result"]), table: z.string().optional(), row: z.number().int().min(0).optional(), column: z.string().optional() }),
  text: z.string().min(1),
});
export type SqlCallout = z.infer<typeof SqlCallout>;

/**
 * The screen a shop app would build from a step's result. Each field names a result column. A report draws a bar per
 * row, measuring `amount`. unit says how amounts print: rupees (the default) or a plain number, for counts.
 */
export const AppView = z.object({
  kind: z.enum(["cards", "list", "report", "form"]),
  unit: z.enum(["rupees", "number"]).optional(),
  url: z.string().min(1),
  title: z.string().min(1),
  fields: z.object({ title: z.string(), meta: z.string().optional(), amount: z.string().optional(), badge: z.string().optional() }),
});
export type AppView = z.infer<typeof AppView>;

/**
 * A scene that takes the Database panel's place. requests: the app's calls to the database, counted.
 * meter: the rows the query read and the pages it touched, from EXPLAIN ANALYZE. rewind: an earlier step's query run
 * again beside this step's own sql, the fix.
 */
export const SqlScene = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("requests"),
    /** The N+1 shape: after the step's query, the app sends each.sql once per row, with that row's param column as $1. */
    each: z.object({ sql: z.string().min(1), param: z.string().min(1) }).optional(),
  }),
  z.object({ kind: z.literal("meter") }),
  /** plan: the query's plan from EXPLAIN, as a tree; analyze runs it and adds the actual rows. */
  z.object({ kind: z.literal("plan"), analyze: z.boolean() }),
  z.object({ kind: z.literal("rewind"), of: z.string().min(1) }),
  /** lanes: two named lanes of statements, played in turn before the step's query; waitsFor draws one waiting on another. */
  z.object({
    kind: z.literal("lanes"),
    names: z.tuple([z.string().min(1), z.string().min(1)]),
    statements: z
      .array(z.object({ lane: z.union([z.literal(0), z.literal(1)]), sql: z.string().min(1), note: z.string().min(1).max(90), waitsFor: z.number().int().nonnegative().optional() }))
      .min(2),
  }),
]);
export type SqlScene = z.infer<typeof SqlScene>;

export const SqlStep = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  tag: StepTag,
  title: z.string().min(1),
  /** Markdown, one to three sentences. */
  body: z.string().min(1),
  sql: z.string().min(1).optional(),
    /** Values for the query's $1, $2…, sent apart from the SQL. */
    params: z.array(z.string()).min(1).optional(),
  /** Lines of sql to highlight, counted from 1. */
  hl: z.array(z.number().int().positive()).optional(),
  /** A data-change step's DML, run before sql; it stays for every later step. */
  change: z.string().min(1).optional(),
  /** What the Database panel shows when there's no replay; by default the tables sql reads. */
  tables: z.array(z.string()).optional(),
  /** What the body claims, checked against the real run. */
  expect: z
    .object({
      rows: z.number().int().min(0).optional(),
      first: z.array(z.unknown()).optional(),
      error: z.string().optional(),
      requests: z.number().int().positive().optional(),
      /** A meter step: the rows the query reads. */
      read: z.number().int().min(0).optional(),
      /** A plan step: a node type the plan must contain, such as "Index Scan". */
      plan: z.string().min(1).optional(),
    })
    .optional(),
  predict: z
    .object({ ask: z.string().min(1), options: z.array(z.string().min(1)).min(2).max(4), answer: z.number().int().min(0), of: z.enum(["rows", "first", "free"]), why: z.string().min(1) })
    .optional(),
  callouts: z.array(SqlCallout).optional(),
  /** Overrides the lesson's app view; null hides the App panel. */
  app: AppView.nullable().optional(),
  scene: SqlScene.optional(),
  /** What the panels show, in words, for screen readers and "Describe this step". */
  summary: z.string().min(1),
});
export type SqlStep = z.infer<typeof SqlStep>;

const MAX_STEP_TITLE = 60;
const MAX_CALLOUT = 90;

/** The rules a walk keeps, beyond each step's shape (LLD §13, "The step file"). */
function walkProblems(walk: SqlStep[]): string[] {
  const out: string[] = [];
  if (walk.length < 6 || walk.length > 12) out.push("a walk has 6 to 12 steps");
  if (walk[0] && walk[0].tag !== "concept" && walk[0].tag !== "query") out.push("a walk starts with a concept or query step");
  if (!walk.some((s) => s.tag === "predict")) out.push("a walk needs a predict step");
  if (!walk.some((s) => s.tag === "watch-out")) out.push("a walk needs a watch-out step");
  const seen = new Set<string>();
  for (const s of walk) {
    const say = (m: string) => out.push(`step ${s.id}: ${m}`);
    if (seen.has(s.id)) out.push(`step id ${s.id} is used twice`);
    seen.add(s.id);
    if (s.tag === "concept" && s.sql) say("a concept step has no sql");
    // A change is replayed inside the step's rollback; a COMMIT there would keep it for good.
    if (s.change && s.change.split(";").some((st) => /^\s*(BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|START|END|ABORT)\b/i.test(st)))
      say("a change can't hold BEGIN, COMMIT or ROLLBACK: it would escape the step's rollback");
    if (s.scene?.kind === "plan" && !s.expect?.plan) say("a plan scene needs expect.plan, the node the plan must show");
    if (s.scene?.kind === "lanes" && s.tables?.length) say("a lanes step shows its lanes, not tables");
    if (s.tag !== "concept" && !s.sql) say(`a ${s.tag} step needs sql`);
    if (s.sql && s.expect?.rows === undefined && s.expect?.error === undefined) say("a step with sql needs expect.rows or expect.error");
    if (s.tag === "predict" && !s.predict) say("a predict step needs predict");
    if (s.predict && s.predict.answer >= s.predict.options.length) say("the answer must be one of the options");
    if (s.tag === "data-change" && !s.change) say("a data-change step needs change");
    if (s.scene?.kind === "meter" && s.expect?.read === undefined) say("a meter step needs expect.read");
    if (s.expect?.plan !== undefined && s.scene?.kind !== "plan") say("expect.plan needs a plan scene");
    const scene = s.scene;
    if (scene?.kind === "rewind" && !walk.slice(0, walk.indexOf(s)).some((e) => e.id === scene.of && e.sql)) say("a rewind names an earlier step that has sql");
    if (scene?.kind === "lanes") {
      if (!scene.statements.some((x) => x.lane === 0) || !scene.statements.some((x) => x.lane === 1)) say("a lanes scene needs a statement in each lane");
      if (scene.statements.some((x, k) => x.waitsFor !== undefined && x.waitsFor >= k)) say("a lane statement waits for an earlier statement");
      // One connection: a savepoint opened by the second lane sits inside the first's, so their transactions can't overlap.
      const open = [false, false];
      let overlap = false;
      for (const x of scene.statements) {
        if (/^\s*(BEGIN|START)\b/i.test(x.sql)) {
          if (open[1 - x.lane]) overlap = true;
          open[x.lane] = true;
        } else if (/^\s*(COMMIT|END|ABORT)\b|^\s*ROLLBACK\s*(;|$)/i.test(x.sql)) open[x.lane] = false;
      }
      if (overlap) say("one lane can't begin while the other's transaction is open: this database has one connection");
    }
    if (s.title.length > MAX_STEP_TITLE) say(`keep the title to ${MAX_STEP_TITLE} characters`);
    if (s.callouts && s.callouts.length > 3) say("at most 3 callouts");
    if (s.callouts?.some((c) => c.text.length > MAX_CALLOUT)) say(`keep each callout to ${MAX_CALLOUT} characters`);
  }
  return out;
}

export const SqlLesson = z.object({
  id: z.string().regex(/^sql-[a-z0-9-]+$/),
  home: z.literal("sql"),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  topic: z.string().min(1),
  title: z.string().min(1).max(40),
  promise: z.string().min(1),
  minutes: z.number().int().positive(),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  syntax: z.object({ code: z.string().min(1), notes: z.array(z.string()) }),
  mistake: z.string().min(1),
  tasks: z.array(SqlTask).min(3).max(5),
  buildsOn: z.array(z.string()),
  cheatsheet: z.array(z.object({ heading: z.string(), text: z.array(z.string()) })).min(1),
  /** The guided walkthrough before the tasks: 6 to 12 steps. Every lesson has one. */
  walk: z.array(SqlStep),
  /** The App panel's default view for the walk's steps. */
  app: AppView.optional(),
  /** SQL run once, committed, after the shop loads, such as a big generated table for index lessons. */
  setup: z.string().min(1).optional(),
  /** Lets the lesson's tasks use BEGIN, COMMIT and ROLLBACK, played on a savepoint inside the outer rollback. */
  transactions: z.boolean().optional(),
}).superRefine((l, ctx) => {
  for (const message of walkProblems(l.walk)) ctx.addIssue({ code: "custom", message, path: ["walk"] });
});
export type SqlLesson = z.infer<typeof SqlLesson>;
