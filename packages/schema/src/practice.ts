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

/** One Practice question (spec §Content), in one of the four version 1 types. */
export const Question = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.literal("choice"), options: z.array(z.string().min(1)).min(2).max(5), answer: z.number().int().min(0), why: z.string().min(1) }),
  z.object({ ...base, type: z.literal("tradeoff"), options: z.array(z.object({ text: z.string().min(1), why: z.string().min(1) })).min(2).max(4), answer: z.number().int().min(0) }),
  z.object({ ...base, type: z.literal("number"), answer: z.number(), unit: z.string().min(1).optional(), why: z.string().min(1) }),
  z.object({ ...base, type: z.literal("order"), items: z.array(z.string().min(1)).min(3).max(8), why: z.string().min(1) }),
]);
export type Question = z.infer<typeof Question>;

/** An answer: an option's index, typed text (napkin math), or the items in the learner's order. */
export type Answer = number | string | string[];
