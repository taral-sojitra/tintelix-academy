import type { Answer, Question } from "@tintelix/schema";
import type { Attempt, CardState } from "@tintelix/store";
import { createEmptyCard, fsrs, generatorParameters, Rating, type Card } from "ts-fsrs";

/** FSRS with short-term learning steps off, so no card comes back the same day (spec §Scheduling). */
const scheduler = fsrs(generatorParameters({ enable_short_term: false }));

/** Napkin math is right within this share of the answer. */
const TOLERANCE = 0.25;
/** New bank questions a day, per device. */
export const NEW_PER_DAY = 10;
/** Mastery halves an answer's weight every this many days. */
const HALF_LIFE_DAYS = 14;
const DAY_MS = 86_400_000;

/** A typed number: commas and spaces are ignored and "1e6" works; anything else is null. */
export function parseNumber(text: string): number | null {
  const s = text.replace(/[,\s]/g, "");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Whether an answer is right: the right option, within 25% of the number, or the exact order. */
export function mark(q: Question, answer: Answer): boolean {
  switch (q.type) {
    case "choice":
    case "tradeoff":
      return answer === q.answer;
    case "number": {
      const given = typeof answer === "number" ? answer : typeof answer === "string" ? parseNumber(answer) : null;
      return given !== null && Math.abs(given - q.answer) <= TOLERANCE * Math.abs(q.answer) + 1e-9;
    }
    case "order":
      return Array.isArray(answer) && answer.length === q.items.length && answer.every((item, i) => item === q.items[i]);
  }
}

const toCard = (c: CardState): Card => ({
  due: new Date(c.due),
  stability: c.stability,
  difficulty: c.difficulty,
  elapsed_days: c.elapsedDays,
  scheduled_days: c.scheduledDays,
  learning_steps: 0,
  reps: c.reps,
  lapses: c.lapses,
  state: c.state,
  last_review: c.lastReview ? new Date(c.lastReview) : undefined,
});

/** The card after one review: wrong is rated Again, right is rated Good. */
export function schedule(prev: CardState | null, meta: Pick<CardState, "questionId" | "lessonId" | "subject" | "topic" | "level">, correct: boolean, now: Date): CardState {
  const next = scheduler.next(prev ? toCard(prev) : createEmptyCard(now), now, correct ? Rating.Good : Rating.Again).card;
  return {
    ...meta,
    due: next.due.toISOString(),
    stability: next.stability,
    difficulty: next.difficulty,
    elapsedDays: next.elapsed_days,
    scheduledDays: next.scheduled_days,
    reps: next.reps,
    lapses: next.lapses,
    state: next.state,
    lastReview: next.last_review ? next.last_review.toISOString() : now.toISOString(),
  };
}

/** The start of tomorrow on this device. */
const nextMidnight = (now: Date) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

/** Cards due before the next local midnight, earliest first. */
export function dueToday(cards: CardState[], now: Date): CardState[] {
  const cutoff = nextMidnight(now).getTime();
  return cards.filter((c) => new Date(c.due).getTime() < cutoff).sort((a, b) => a.due.localeCompare(b.due));
}

/** When the next card after today is due, or null when none is. */
export function nextDue(cards: CardState[], now: Date): Date | null {
  const cutoff = nextMidnight(now).getTime();
  const later = cards.map((c) => new Date(c.due).getTime()).filter((t) => t >= cutoff);
  return later.length === 0 ? null : new Date(Math.min(...later));
}

/** Today's new bank questions: unseen, on reached steps, in the order given, up to what's left of the daily limit. */
export function pickNew(questions: Question[], seen: ReadonlySet<string>, reached: (q: Question) => boolean, introducedToday: number, limit = NEW_PER_DAY): Question[] {
  const left = Math.max(0, limit - introducedToday);
  return questions.filter((q) => !seen.has(`q:${q.id}`) && reached(q)).slice(0, left);
}

export interface TopicMastery {
  subject: string;
  topic: string;
  lessonId: string;
  pct: number;
  answers: number;
}

export interface SubjectMastery {
  subject: string;
  pct: number;
  answers: number;
}

/**
 * Accuracy per topic over reviews (every Practice answer and each prediction's first lesson answer), weighted by
 * level and halved every 14 days; a subject is the answer-weighted mean of its topics. Whole percents.
 */
export function mastery(attempts: Attempt[], cards: CardState[], now: Date): { topics: TopicMastery[]; subjects: SubjectMastery[] } {
  const byId = new Map(cards.map((c) => [c.questionId, c]));
  const firstPredict = new Set<string>();
  const topics = new Map<string, { subject: string; topic: string; lessonId: string; right: number; total: number; answers: number }>();
  for (const a of attempts) {
    const c = byId.get(a.questionId);
    if (!c) continue;
    if (a.source === "predict") {
      if (firstPredict.has(a.questionId)) continue;
      firstPredict.add(a.questionId);
    }
    const age = Math.max(0, (now.getTime() - new Date(a.at).getTime()) / DAY_MS);
    const w = c.level * 0.5 ** (age / HALF_LIFE_DAYS);
    const key = `${c.subject}\u0000${c.topic}`;
    const t = topics.get(key) ?? { subject: c.subject, topic: c.topic, lessonId: c.lessonId, right: 0, total: 0, answers: 0 };
    t.total += w;
    if (a.correct) t.right += w;
    t.answers += 1;
    topics.set(key, t);
  }
  const subjects = new Map<string, { sum: number; answers: number }>();
  for (const t of topics.values()) {
    const s = subjects.get(t.subject) ?? { sum: 0, answers: 0 };
    s.sum += (t.right / t.total) * t.answers;
    s.answers += t.answers;
    subjects.set(t.subject, s);
  }
  return {
    topics: [...topics.values()].map((t) => ({ subject: t.subject, topic: t.topic, lessonId: t.lessonId, pct: Math.round((100 * t.right) / t.total), answers: t.answers })),
    subjects: [...subjects.entries()].map(([subject, s]) => ({ subject, pct: Math.round((100 * s.sum) / s.answers), answers: s.answers })),
  };
}

/** The topic with the lowest mastery among those with at least 3 answers. */
export function weakest(topics: TopicMastery[]): TopicMastery | null {
  return topics.filter((t) => t.answers >= 3).reduce<TopicMastery | null>((low, t) => (low === null || t.pct < low.pct ? t : low), null);
}
