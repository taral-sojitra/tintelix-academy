import { z } from "zod";
import { AppView } from "./sql";

/**
 * One task in an API lesson. The learner's request and the solution each go to a fresh shop, and the replies are
 * compared (the APIs design, "Tasks and the checker").
 */
export const ApiTask = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  prompt: z.string().min(1),
  starter: z.string().min(1),
  hint: z.string().min(1),
  solution: z.string().min(1),
  /** Request headers the learner's request must carry, such as Idempotency-Key, whose absence may not change the reply. */
  sends: z.array(z.string().min(1)).optional(),
  /** Reply headers whose values must match the solution's, such as Location. */
  headers: z.array(z.string().min(1)).optional(),
  /** A request sent to both shops afterwards: the same reply means the learner's request changed the shop the same way. */
  verify: z.string().min(1).optional(),
});
export type ApiTask = z.infer<typeof ApiTask>;

/** What kind of moment a walkthrough step is. */
export const ApiStepTag = z.enum(["concept", "request", "predict", "watch-out", "pattern"]);
export type ApiStepTag = z.infer<typeof ApiStepTag>;

/** A claim about a JSON reply: the value at an RFC 6901 pointer equals something, or exists (or doesn't). */
export const JsonCheck = z.object({
  pointer: z.string().regex(/^(\/.*)?$/, { message: "a JSON pointer is empty or starts with /" }),
  equals: z.unknown().optional(),
  exists: z.boolean().optional(),
});
export type JsonCheck = z.infer<typeof JsonCheck>;

export const ApiStep = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  tag: ApiStepTag,
  title: z.string().min(1),
  /** Markdown, one to three sentences. */
  body: z.string().min(1),
  /** The request or requests the step sends, as plain HTTP; ### separates several. */
  request: z.string().min(1).optional(),
  /** An exchange shown from a recording instead of sent: one the sandbox can't run, like a sign-in server's redirect. */
  recorded: z
    .object({
      request: z.string().min(1),
      response: z.string().min(1),
      /** Why it's a recording, finishing "Recorded: …". */
      note: z.string().min(1).optional(),
    })
    .optional(),
  /** Lines of request to highlight, counted from 1. */
  hl: z.array(z.number().int().positive()).optional(),
  /** What the body claims about the last reply, checked against the real run; error is the parse error a broken request gets. */
  expect: z
    .object({
      status: z.number().int().min(100).max(599).optional(),
      items: z.number().int().min(0).optional(),
      json: z.array(JsonCheck).optional(),
      /** Reply header values, names matched in any case. */
      headers: z.record(z.string(), z.string()).optional(),
      error: z.string().min(1).optional(),
    })
    .optional(),
  predict: z
    .object({ ask: z.string().min(1), options: z.array(z.string().min(1)).min(2).max(4), answer: z.number().int().min(0), of: z.enum(["status", "items", "free"]), why: z.string().min(1) })
    .optional(),
  /** Overrides the lesson's App view; null hides the App panel. Fields name the reply's JSON keys. */
  app: AppView.nullable().optional(),
  /** What the panels show, in words, for screen readers and "Describe this step". */
  summary: z.string().min(1),
});
export type ApiStep = z.infer<typeof ApiStep>;

const MAX_STEP_TITLE = 60;

function walkProblems(walk: ApiStep[]): string[] {
  const out: string[] = [];
  if (walk.length < 6 || walk.length > 12) out.push("a walk has 6 to 12 steps");
  if (walk[0] && walk[0].tag !== "concept" && walk[0].tag !== "request") out.push("a walk starts with a concept or request step");
  if (!walk.some((s) => s.tag === "predict")) out.push("a walk needs a predict step");
  if (!walk.some((s) => s.tag === "watch-out")) out.push("a walk needs a watch-out step");
  const seen = new Set<string>();
  for (const s of walk) {
    const say = (m: string) => out.push(`step ${s.id}: ${m}`);
    if (seen.has(s.id)) out.push(`step id ${s.id} is used twice`);
    seen.add(s.id);
    if (s.tag === "concept" && s.request) say("a concept step has no request");
    if (s.recorded && (s.request || s.expect || s.predict)) say("a recorded step has no request, expect or predict");
    if (s.tag === "concept" && s.recorded) say("a concept step has no recorded exchange");
    if (s.tag !== "concept" && !s.request && !s.recorded) say(`a ${s.tag} step needs request`);
    if (s.request && s.expect?.status === undefined && s.expect?.error === undefined) say("a step with a request needs expect.status or expect.error");
    if (s.tag === "predict" && !s.predict) say("a predict step needs predict");
    if (s.predict && s.predict.answer >= s.predict.options.length) say("the answer must be one of the options");
    if (s.title.length > MAX_STEP_TITLE) say(`keep the title to ${MAX_STEP_TITLE} characters`);
  }
  return out;
}

export const ApiLesson = z
  .object({
    id: z.string().regex(/^api-[a-z0-9-]+$/),
    home: z.literal("apis"),
    slug: z.string().regex(/^[a-z0-9-]+$/),
    topic: z.string().min(1),
    title: z.string().min(1).max(40),
    promise: z.string().min(1),
    minutes: z.number().int().positive(),
    level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    syntax: z.object({ code: z.string().min(1), notes: z.array(z.string()) }),
    mistake: z.string().min(1),
    tasks: z.array(ApiTask).min(3).max(5),
    buildsOn: z.array(z.string()),
    cheatsheet: z.array(z.object({ heading: z.string(), text: z.array(z.string()) })).min(1),
    /** The guided walkthrough before the tasks: 6 to 12 steps. */
    walk: z.array(ApiStep),
    /** The App panel's default view for the walk's steps. */
    app: AppView.optional(),
    /** The shop this lesson's requests go to, when it isn't the plain one (see ShopOptions): /v2, API keys, OAuth, CORS. */
    shop: z
      .object({ versioning: z.boolean().optional(), apiKeys: z.boolean().optional(), oauth: z.boolean().optional(), cors: z.boolean().optional(), rateLimit: z.boolean().optional(), idempotency: z.boolean().optional(), graphql: z.boolean().optional(), rpc: z.boolean().optional(), webhooks: z.boolean().optional() })
      .optional(),
  })
  .superRefine((l, ctx) => {
    for (const message of walkProblems(l.walk)) ctx.addIssue({ code: "custom", message, path: ["walk"] });
  });
export type ApiLesson = z.infer<typeof ApiLesson>;
