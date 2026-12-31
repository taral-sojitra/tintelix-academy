import { learnCards, SUBJECT_TITLES } from "@tintelix/content/light";
import { schedule } from "@tintelix/practice";
import type { Store } from "@tintelix/store";

const cards = new Set(learnCards);

/** The lesson a prediction was answered in: what its card is filed under. */
export interface PredictionLesson {
  id: string;
  home: string;
  topic: string;
}

/**
 * A lesson prediction was answered: always keep the attempt; the first answer to a prediction that is a Practice card
 * creates its card, and later answers leave the card alone (spec §Rules). The card is filed under the lesson's home
 * subject and topic.
 */
export async function recordPrediction(store: Store, lesson: PredictionLesson, stepId: string, chosen: number, correct: boolean, now = new Date()): Promise<void> {
  const questionId = `learn:${lesson.id}/${stepId}`;
  await store.addAttempt({ questionId, source: "predict", answer: chosen, correct, ms: 0, at: now.toISOString(), synced: false });
  if (!cards.has(`${lesson.id}/${stepId}`) || (await store.getCard(questionId))) return;
  await store.putCard(schedule(null, { questionId, lessonId: lesson.id, subject: SUBJECT_TITLES[lesson.home] ?? lesson.home, topic: lesson.topic, level: 1 }, correct, now));
}
