import { learnCards, lessonSteps } from "@tintelix/content";
import { schedule } from "@tintelix/practice";
import type { Store } from "@tintelix/store";

const cards = new Set(learnCards);
let lessons: ReturnType<typeof lessonSteps> | null = null;

/**
 * A lesson prediction was answered: always keep the attempt; the first answer to a prediction that is a Practice card
 * creates its card, and later answers leave the card alone (spec §Rules).
 */
export async function recordPrediction(store: Store, lessonId: string, stepId: string, chosen: number, correct: boolean, now = new Date()): Promise<void> {
  const questionId = `learn:${lessonId}/${stepId}`;
  await store.addAttempt({ questionId, source: "predict", answer: chosen, correct, ms: 0, at: now.toISOString(), synced: false });
  if (!cards.has(`${lessonId}/${stepId}`) || (await store.getCard(questionId))) return;
  const info = (lessons ??= lessonSteps()).get(lessonId);
  if (!info) return;
  await store.putCard(schedule(null, { questionId, lessonId, subject: info.subject, topic: info.topic, level: 1 }, correct, now));
}
