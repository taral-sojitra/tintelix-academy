import { z } from "zod";

const base = {
  /** Unique across the bank, kebab-case; the card id is `q:<id>`. */
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  /** The lesson the question belongs to, by id. */
  lesson: z.string().min(1),
  /** The step it tests, by id; "Go to the lesson step" opens it. */
  step: z.string().min(1),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  prompt: z.string().min(1),
  /** A lesson model output the answer must equal, checked by the content test. */
  model: z.object({ inputs: z.record(z.string(), z.number()), output: z.string() }).optional(),
};

/** One Practice question (spec §Content): the four version 1 types, and DSA's Spot the pattern, Find the bug and Guided solve. */
/** A number answer is right within this share of the right one (napkin maths). */
export const NUMBER_TOLERANCE = 0.25;

export const Question = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.literal("choice"), options: z.array(z.string().min(1)).min(2).max(5), answer: z.number().int().min(0), why: z.string().min(1) }),
  z.object({ ...base, type: z.literal("tradeoff"), options: z.array(z.object({ text: z.string().min(1), why: z.string().min(1) })).min(2).max(4), answer: z.number().int().min(0) }),
  // trap: a common wrong answer; the check makes sure the margin below would mark it wrong.
  z.object({ ...base, type: z.literal("number"), answer: z.number(), unit: z.string().min(1).optional(), trap: z.number().optional(), why: z.string().min(1) }),
  z.object({ ...base, type: z.literal("order"), items: z.array(z.string().min(1)).min(3).max(8), why: z.string().min(1) }),
  // Spot the pattern (DSA): the prompt is a problem statement; the options are four lesson ids, the right one the
  // question's own lesson; the signal says what in the statement gives the pattern away.
  z.object({ ...base, type: z.literal("pattern"), options: z.array(z.string().min(1)).length(4), answer: z.number().int().min(0), signal: z.string().min(1) }),
  // Find the bug (DSA): the prompt says what the code should do. The code is the step's run's listing with one line
  // changed in each language: `change` finds `from` and puts `to` in its place, and `to` carries the `@bad` mark. It
  // fails on a lesson preset or on its own labelled input. The buggy run that draws its picture is bugAlgos[id].
  z.object({
    ...base,
    type: z.literal("bug"),
    run: z.string().min(1),
    preset: z.string().min(1).optional(),
    input: z.object({ label: z.string().min(1), value: z.record(z.string(), z.unknown()) }).optional(),
    change: z.object({ ts: z.tuple([z.string().min(1), z.string().min(1)]), py: z.tuple([z.string().min(1), z.string().min(1)]) }),
    why: z.string().min(1),
  }),
  // Guided solve (DSA): the prompt is the lesson's problem, taken through lesson 1's six steps as seven checkpoints. The
  // edge and test answers come from the run (`edge.preset`, `test.input`); `wrong` holds the other options. `code` gives
  // the block of the run's listing to put back in order, per language: first and last line, 1-based.
  z.object({
    ...base,
    type: z.literal("guided"),
    run: z.string().min(1),
    leetcode: z.string().regex(/^[a-z0-9-]+$/),
    // The LeetCode problem is a related one, not the lesson's own: the card says "try a related problem".
    related: z.literal(true).optional(),
    restate: z.object({ options: z.array(z.string().min(1)).length(3), answer: z.number().int().min(0), why: z.string().min(1) }),
    clarify: z.object({ options: z.array(z.string().min(1)).length(4), answer: z.array(z.number().int().min(0)).length(2), why: z.string().min(1) }),
    edge: z.object({ preset: z.string().min(1), label: z.string().min(1), wrong: z.array(z.unknown()).min(1).max(3), why: z.string().min(1) }),
    // `run`: the lesson run whose time the right option must be (its slow run, when that's this problem's brute force).
    // `approach`: the brute force in words, where no lesson run is it (otherwise the run's label names it).
    brute: z.object({ options: z.array(z.string().min(1)).length(4), answer: z.number().int().min(0), why: z.string().min(1), run: z.string().min(1).optional(), approach: z.string().min(1).optional() }),
    pattern: z.object({ misses: z.array(z.string().min(1)).length(3), why: z.string().min(1) }),
    // `also`: other orders of the block that work just as well (independent lines), as indices into it; the build checks
    // that exactly these work, and the card accepts them.
    code: z.object({
      ts: z.tuple([z.number().int().min(1), z.number().int().min(1)]),
      py: z.tuple([z.number().int().min(1), z.number().int().min(1)]),
      also: z.object({ ts: z.array(z.array(z.number().int().min(0))), py: z.array(z.array(z.number().int().min(0))) }).optional(),
      // More inputs for the order check alone, never shown: an order can return the right answers, only far too slowly.
      cases: z.array(z.record(z.string(), z.unknown())).optional(),
    }),
    test: z.object({ label: z.string().min(1), input: z.record(z.string(), z.unknown()), wrong: z.array(z.unknown()).min(1).max(3) }),
  }),
]);
export type Question = z.infer<typeof Question>;

/** An answer: an option's index, typed text (napkin math), or the items in the learner's order. */
export type Answer = number | string | string[];

/**
 * Every problem with a question bank, one line per problem naming the question: an unknown lesson or step, a repeated
 * id, an answer that isn't an option, a field the schema rejects, a number answer that is 0 or not finite.
 * `steps` maps each lesson id to its step ids.
 */
export function checkQuestions(questions: Question[], steps: ReadonlyMap<string, readonly string[]>): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const q of questions) {
    const say = (what: string) => problems.push(`question ${q.id}: ${what}`);
    const lessonSteps = steps.get(q.lesson);
    if (!lessonSteps) say(`lesson ${q.lesson} does not exist`);
    else if (!lessonSteps.includes(q.step)) say(`lesson ${q.lesson} has no step ${q.step}`);
    if (seen.has(q.id)) say("duplicate id");
    seen.add(q.id);
    if ((q.type === "choice" || q.type === "tradeoff" || q.type === "pattern") && q.answer >= q.options.length) say(`answer ${q.answer} is not one of its ${q.options.length} options`);
    const issues = (Question.safeParse(q).error?.issues ?? []).filter((i) => !(q.type === "number" && i.path[0] === "answer"));
    if (issues[0]) say(`invalid (${issues[0].path.join(".")})`);
    if (q.type === "number" && (!Number.isFinite(q.answer) || q.answer === 0)) say("the answer must be a finite number other than 0");
    if (q.type === "number" && q.trap !== undefined && Math.abs(q.trap - q.answer) <= NUMBER_TOLERANCE * Math.abs(q.answer))
      say(`its common wrong answer ${q.trap} is within 25% of ${q.answer}, so it would be marked right`);
  }
  return problems;
}
