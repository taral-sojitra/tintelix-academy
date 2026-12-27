import { learnCards, lessonSteps, practiceQuestions, predictionCard, type PredictionCard } from "@tintelix/content";
import { dueToday, mark, mastery, nextDue, schedule, weakest, type SubjectMastery, type TopicMastery } from "@tintelix/practice";
import type { Answer, Question } from "@tintelix/schema";
import type { Store } from "@tintelix/store";
import { dayKey, freshQuestions, NEW_PREF, type PracticeIndex } from "./due";

/** What a card asks: a bank question, or a lesson prediction with its step. */
export type CardContent = { kind: "question"; question: Question } | { kind: "prediction"; prediction: PredictionCard };

/** One card as a session shows it. `href` opens the lesson at the step the card tests. */
export interface SessionCard {
  id: string;
  subject: string;
  topic: string;
  lessonId: string;
  stepId: string;
  level: number;
  href: string;
  content: CardContent;
}

export interface PracticeData {
  /** False when this browser can't keep answers. */
  available: boolean;
  /** Cards due before tomorrow, earliest first. */
  due: SessionCard[];
  /** Today's new bank questions, on steps the learner has reached. */
  fresh: SessionCard[];
  /** When the next card after today is due. */
  next: Date | null;
  topics: TopicMastery[];
  subjects: SubjectMastery[];
  weakest: TopicMastery | null;
  /** Every card the learner has, soonest due first ("Practise anyway"). */
  cards: SessionCard[];
  /** A topic's cards, soonest due first, then its unseen questions on reached steps. */
  topicCards(lessonId: string): SessionCard[];
}

/** "Practise anyway" draws at most this many cards. */
export const ANYWAY_LIMIT = 20;

let index: ReturnType<typeof lessonSteps> | null = null;
const lessonsIndex = () => (index ??= lessonSteps());
const questions = new Map(practiceQuestions.map((q) => [q.id, q]));

/** The content facts Home's card needs, built on the server and passed down (see due.ts). */
let built: PracticeIndex | null = null;
export function practiceIndex(): PracticeIndex {
  return (built ??= {
    questions: practiceQuestions.map((q) => ({ id: q.id, lesson: q.lesson, at: lessonsIndex().get(q.lesson)?.steps.indexOf(q.step) ?? -1 })),
    cards: [...practiceQuestions.map((q) => `q:${q.id}`), ...learnCards.map((id) => `learn:${id}`)],
  });
}

/** The link that opens a lesson at a step: DSA lessons read #id, every other lesson ?step=id. */
export function stepLink(lessonId: string, stepId: string): string {
  const href = lessonsIndex().get(lessonId)?.href ?? "/";
  return href.startsWith("/dsa/") ? `${href}#${stepId}` : `${href}?step=${encodeURIComponent(stepId)}`;
}

/** The card a card id names (`q:<question>` or `learn:<lesson>/<step>`), or null when its content is gone. */
export function toSessionCard(id: string): SessionCard | null {
  if (id.startsWith("q:")) {
    const q = questions.get(id.slice(2));
    const lesson = q && lessonsIndex().get(q.lesson);
    if (!q || !lesson) return null;
    return { id, subject: lesson.subject, topic: lesson.topic, lessonId: q.lesson, stepId: q.step, level: q.level, href: stepLink(q.lesson, q.step), content: { kind: "question", question: q } };
  }
  if (id.startsWith("learn:")) {
    const p = predictionCard(id.slice(6));
    const lesson = p && lessonsIndex().get(p.lessonId);
    if (!p || !lesson) return null;
    return { id, subject: lesson.subject, topic: lesson.topic, lessonId: p.lessonId, stepId: p.stepId, level: 1, href: stepLink(p.lessonId, p.stepId), content: { kind: "prediction", prediction: p } };
  }
  return null;
}

const present = (c: SessionCard | null): c is SessionCard => c !== null;

/** Everything the Practice page and Home's card show, read from this device. */
export async function loadPractice(store: Store, now: Date): Promise<PracticeData> {
  const [available, cards, attempts, progress, newPref] = await Promise.all([store.available(), store.allCards(), store.allAttempts(), store.allProgress(), store.getPref(NEW_PREF, { day: "", count: 0 })]);
  const furthest = new Map(progress.map((p) => [p.lessonId, p.furthestStep]));
  const reached = (q: Question) => {
    const at = lessonsIndex().get(q.lesson)?.steps.indexOf(q.step) ?? -1;
    return at >= 0 && (furthest.get(q.lesson) ?? -1) >= at;
  };
  const seen = new Set(cards.map((c) => c.questionId));
  const introduced = newPref.day === dayKey(now) ? newPref.count : 0;
  const m = mastery(attempts, cards, now);
  const soonest = [...cards].sort((a, b) => a.due.localeCompare(b.due));
  return {
    available,
    due: dueToday(cards, now).map((c) => toSessionCard(c.questionId)).filter(present),
    fresh: freshQuestions(practiceIndex(), seen, furthest, introduced).map((q) => toSessionCard(`q:${q.id}`)).filter(present),
    next: nextDue(cards, now),
    topics: m.topics,
    subjects: m.subjects,
    weakest: weakest(m.topics),
    cards: soonest.map((c) => toSessionCard(c.questionId)).filter(present),
    topicCards: (lessonId) => [
      ...soonest.filter((c) => c.lessonId === lessonId).map((c) => toSessionCard(c.questionId)),
      ...practiceQuestions.filter((q) => q.lesson === lessonId && !seen.has(`q:${q.id}`) && reached(q)).map((q) => toSessionCard(`q:${q.id}`)),
    ].filter(present),
  };
}

/** Whether an answer to a card is right. */
export function isRight(card: SessionCard, answer: Answer): boolean {
  return card.content.kind === "question" ? mark(card.content.question, answer) : answer === card.content.prediction.answer;
}

/**
 * Marks an answer, keeps it as a Practice attempt and reschedules the card. `countNew` counts a first answer to a
 * bank question against today's new questions (the "Start review" queue; a topic's session doesn't).
 */
export async function answerCard(store: Store, card: SessionCard, answer: Answer, ms: number, now: Date, countNew = false): Promise<boolean> {
  const correct = isRight(card, answer);
  const prev = await store.getCard(card.id);
  await store.addAttempt({ questionId: card.id, source: "practice", answer, correct, ms, at: now.toISOString(), synced: false });
  await store.putCard(schedule(prev, { questionId: card.id, lessonId: card.lessonId, subject: card.subject, topic: card.topic, level: card.level }, correct, now));
  if (!prev && countNew && card.content.kind === "question") {
    const pref = await store.getPref(NEW_PREF, { day: "", count: 0 });
    const today = dayKey(now);
    await store.setPref(NEW_PREF, { day: today, count: (pref.day === today ? pref.count : 0) + 1 });
  }
  return correct;
}
