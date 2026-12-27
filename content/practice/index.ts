import type { Question } from "@tintelix/schema";
import { availabilityQuestions } from "./system-design/availability";
import { estimationQuestions } from "./system-design/estimation";
import { latencyPercentilesQuestions } from "./system-design/latency-percentiles";
import { queueingQuestions } from "./system-design/queueing";

export { learnCards } from "./learn";

/** Every Practice question, in lesson order. */
export const practiceQuestions: Question[] = [...latencyPercentilesQuestions, ...queueingQuestions, ...availabilityQuestions, ...estimationQuestions];
