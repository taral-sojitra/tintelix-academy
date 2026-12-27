import { learnCards, lessonSteps, practiceQuestions, predictionCard, subjects, type PredictionCard } from "@tintelix/content";
import { dueToday, mark, mastery, nextDue, schedule, weakest, type SubjectMastery, type TopicMastery } from "@tintelix/practice";
import type { Answer, Question } from "@tintelix/schema";
import type { Store } from "@tintelix/store";
import { dayKey, freshQuestions, furthestByLesson, NEW_PREF, type PracticeIndex } from "./due";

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

/** Subjects taught by a walkthrough then tasks, whose questions sit on walkthrough steps. */
const WALK_SUBJECTS = ["apis", "sql", "linux"];
/** A lesson that lives in this subject: no home set, or this subject's own (a lesson shared from elsewhere lives there). */
const isOwn = (l: { home?: string }, subject: string) => !l.home || l.home === subject;

let built: PracticeIndex | null = null;
/** The content facts Home's card needs, built on the server and passed down (see due.ts). */
export function practiceIndex(): PracticeIndex {
  if (built) return built;
  // Site order: subject, module, lesson as the subject pages list them; then the step; ties keep file order.
  // A lesson listed by more than one subject (load balancing, say) keeps its first place, under its home subject.
  const place = new Map<string, number>();
  for (const id of subjects.flatMap((x) => x.modules.flatMap((m) => m.lessons.map((l) => l.id)))) if (!place.has(id)) place.set(id, place.size);
  const rank = (lesson: string) => place.get(lesson) ?? Number.MAX_SAFE_INTEGER;
  const entries = practiceQuestions.map((q) => ({ id: q.id, lesson: q.lesson, at: lessonsIndex().get(q.lesson)?.steps.indexOf(q.step) ?? -1 }));
  return (built = {
    questions: entries
      .map((q, i) => ({ q, i }))
      .sort((a, b) => rank(a.q.lesson) - rank(b.q.lesson) || a.q.lesson.localeCompare(b.q.lesson) || a.q.at - b.q.at || a.i - b.i)
      .map(({ q }) => q),
    cards: [...practiceQuestions.map((q) => `q:${q.id}`), ...learnCards.map((id) => `learn:${id}`)],
    walk: subjects.filter((x) => WALK_SUBJECTS.includes(x.id)).flatMap((x) => x.modules.flatMap((m) => m.lessons.filter((l) => isOwn(l, x.id)).map((l) => l.id))),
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
  const furthest = furthestByLesson(progress, new Set(practiceIndex().walk));
  // Every stored id counts as seen, so a removed question's card is never offered as new again; the rest of the page
  // reads only cards whose question or prediction still exists.
  const seen = new Set(cards.map((c) => c.questionId));
  const live = cards.filter((c) => toSessionCard(c.questionId) !== null);
  const introduced = newPref.day === dayKey(now) ? newPref.count : 0;
  const m = mastery(attempts, live, now);
  const soonest = [...live].sort((a, b) => a.due.localeCompare(b.due));
  const index = practiceIndex();
  return {
    available,
    due: dueToday(live, now).map((c) => toSessionCard(c.questionId)).filter(present),
    fresh: freshQuestions(index, seen, furthest, introduced).map((q) => toSessionCard(`q:${q.id}`)).filter(present),
    next: nextDue(live, now),
    topics: m.topics,
    subjects: m.subjects,
    weakest: weakest(m.topics),
    cards: soonest.map((c) => toSessionCard(c.questionId)).filter(present),
    topicCards: (lessonId) => [
      ...soonest.filter((c) => c.lessonId === lessonId).map((c) => toSessionCard(c.questionId)),
      ...index.questions.filter((q) => q.lesson === lessonId && !seen.has(`q:${q.id}`) && q.at >= 0 && (furthest.get(lessonId) ?? -1) >= q.at).map((q) => toSessionCard(`q:${q.id}`)),
    ].filter(present),
  };
}

/** When the next card is due, as the Practice page and a session's end say it: "tomorrow", "in 3 days", or a date. */
export function nextCardText(next: Date, now: Date): string {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(next) - day(now)) / 86_400_000);
  if (days <= 1) return "tomorrow";
  if (days <= 6) return `in ${days} days`;
  return next.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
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
