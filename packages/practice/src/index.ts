import { NUMBER_TOLERANCE, type Answer, type Question } from "@tintelix/schema";
import type { Attempt, CardState } from "@tintelix/store";
import { createEmptyCard, fsrs, generatorParameters, Rating, type Card } from "ts-fsrs";

import { nextMidnight } from "./due";

export { dueToday, NEW_PER_DAY, nextDue, nextMidnight, pickNew } from "./due";

/** FSRS with short-term learning steps off, so no card comes back the same day (spec §Scheduling). */
const scheduler = fsrs(generatorParameters({ enable_short_term: false }));

/** Mastery halves an answer's weight every this many days. */
const HALF_LIFE_DAYS = 14;
const DAY_MS = 86_400_000;

/** Units a learner may type after the number, besides the question's own. */
const UNITS = ["%", "ms", "/s", "a second", "per second"];
const escape = (u: string) => u.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/**
 * A typed number: commas and spaces are ignored, "1e6" works, a leading ~ or ≈ is dropped, then a leading ₹, and so is
 * one trailing unit (the question's own, or %, ms, /s, "a second"). Anything else is null.
 */
export function parseNumber(text: string, unit?: string): number | null {
  let s = text.trim().replace(/^[~≈]\s*/, "").replace(/^₹\s*/, "");
  const units = [...new Set([unit, ...UNITS].filter((u): u is string => !!u))].sort((a, b) => b.length - a.length);
  const trailing = new RegExp(`\\s*(?:${units.map(escape).join("|")})$`, "i");
  s = s.replace(trailing, "").replace(/[,\s]/g, "");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Whether an answer is right: the right option, within 25% of the number, or the exact order. */
export function mark(q: Question, answer: Answer): boolean {
  switch (q.type) {
    case "choice":
    case "tradeoff":
    case "pattern":
      return answer === q.answer;
    case "number": {
      const given = typeof answer === "number" ? answer : typeof answer === "string" ? parseNumber(answer, q.unit) : null;
      return given !== null && Math.abs(given - q.answer) <= NUMBER_TOLERANCE * Math.abs(q.answer) + 1e-9;
    }
    case "order":
      return Array.isArray(answer) && answer.length === q.items.length && answer.every((item, i) => item === q.items[i]);
    case "bug":
      // Its answer is a line of a changed listing, which only the resolved card knows (Practice's isRight).
      throw new Error(`A Find the bug card is marked against its listing, not by mark(): ${q.id}`);
    case "guided":
      // Seven checkpoints, marked by the card as the learner goes.
      throw new Error(`A guided solve is marked by its card, not by mark(): ${q.id}`);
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
  // FSRS counts days as 24 hours; on a 25-hour day that can land before midnight, so never earlier than tomorrow.
  const due = new Date(Math.max(next.due.getTime(), nextMidnight(now).getTime()));
  return {
    ...meta,
    due: due.toISOString(),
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
