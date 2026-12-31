import type { ShopOptions } from "@tintelix/api";
import { apiLessons, dsaBugCard, dsaGuidedCard, dsaPredictionCard, learnCards, lessonSteps, linuxLessons, practiceQuestions, predictionCard, sqlLessons, subjects, type DsaBugCard, type DsaGuidedCard, type DsaPredictionCard, type PredictionCard } from "@tintelix/content";
import { dueToday, mark, mastery, nextDue, schedule, weakest, type SubjectMastery, type TopicMastery } from "@tintelix/practice";
import type { Answer, ApiTask, Question, ShellLesson, ShellTask, SqlTask } from "@tintelix/schema";
import type { Store } from "@tintelix/store";
import { backfillDsaPredictions } from "./backfill";
import { dayKey, freshCards, furthestByLesson, NEW_PREF, readSolved, unlocked, type FreshEntry, type PracticeIndex } from "./due";

/** A SQL lesson task as a card, with what its database needs to run it the way its lesson does. */
export interface SqlTaskContent {
  subject: "sql";
  lessonId: string;
  slug: string;
  title: string;
  task: SqlTask;
  setup?: string;
  transactions?: boolean;
}

/** An API lesson task as a card, with the lesson's shop options (API keys, OAuth, rate limits…) for its check. */
export interface ApiTaskContent {
  subject: "api";
  lessonId: string;
  slug: string;
  title: string;
  task: ApiTask;
  shop?: ShopOptions;
}

/** A Linux lesson task as a card, with the lesson's start state, which each card's machine is built from. */
export interface LinuxTaskContent {
  subject: "linux";
  lessonId: string;
  slug: string;
  title: string;
  task: ShellTask;
  start?: ShellLesson["start"];
}

/** A lesson task as a card: the task, and what its engine needs to run it the way its lesson does. */
export type TaskCardContent = SqlTaskContent | ApiTaskContent | LinuxTaskContent;

/**
 * What a card asks: a bank question, a lesson prediction with its step, a DSA prediction on its paused frame, or a
 * lesson task to solve again.
 */
export type CardContent =
  | { kind: "question"; question: Question }
  | { kind: "prediction"; prediction: PredictionCard }
  | { kind: "dsa"; dsa: DsaPredictionCard }
  | { kind: "bug"; bug: DsaBugCard }
  | { kind: "guided"; guided: DsaGuidedCard }
  | { kind: "task"; task: TaskCardContent };

/** Task cards are applied skill, so they weigh as level 2 in mastery. */
export const TASK_LEVEL = 2;
/** The pref where a subject's task pages list the tasks solved in a lesson. */
const TASK_PREFS = { sql: "sql-tasks:", api: "api-tasks:", linux: "linux-tasks:" } as const;
const taskCards = new Map<string, TaskCardContent>([
  ...sqlLessons.flatMap((l) =>
    l.tasks.map((t): [string, TaskCardContent] => [`task:${l.id}/${t.id}`, { subject: "sql", lessonId: l.id, slug: l.slug, title: l.title, task: t, ...(l.setup ? { setup: l.setup } : {}), ...(l.transactions ? { transactions: true } : {}) }]),
  ),
  ...apiLessons.flatMap((l) => l.tasks.map((t): [string, TaskCardContent] => [`task:${l.id}/${t.id}`, { subject: "api", lessonId: l.id, slug: l.slug, title: l.title, task: t, ...(l.shop ? { shop: l.shop } : {}) }])),
  ...linuxLessons.flatMap((l) => l.tasks.map((t): [string, TaskCardContent] => [`task:${l.id}/${t.id}`, { subject: "linux", lessonId: l.id, slug: l.slug, title: l.title, task: t, ...(l.start ? { start: l.start } : {}) }])),
]);
/** Each subject's task lessons, to find where a task sits in its lesson. */
const TASK_LESSONS: Record<TaskCardContent["subject"], { id: string; tasks: { id: string }[] }[]> = { sql: sqlLessons, api: apiLessons, linux: linuxLessons };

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
  /** A topic's cards, soonest due first, then its unseen questions on reached steps; never a Spot the pattern card. */
  topicCards(lessonId: string): SessionCard[];
  /** The Spot the pattern drill: every unlocked pattern card, seen or new, in bank order (the drill shuffles them). */
  patternCards: SessionCard[];
}

/** "Practise anyway" draws at most this many cards. */
export const ANYWAY_LIMIT = 20;

let index: ReturnType<typeof lessonSteps> | null = null;
const lessonsIndex = () => (index ??= lessonSteps());
const questions = new Map(practiceQuestions.map((q) => [q.id, q]));
/** Whether a card id is a Spot the pattern card, whose lesson is its answer. */
const isPattern = (card: string) => card.startsWith("q:") && questions.get(card.slice(2))?.type === "pattern";
/** Where a lesson's pattern card is: its spot step. */
const spotAt = (lesson: string) => lessonsIndex().get(lesson)?.steps.indexOf("spot") ?? -1;
/** Spot the pattern cards queue at lesson 23's pattern card, after every lesson they draw on, not beside their answer. */
const PATTERN_PLACE = "dsa-spotting-patterns";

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
  const entries = practiceQuestions.map((q) => ({
    id: q.id,
    lesson: q.lesson,
    at: lessonsIndex().get(q.lesson)?.steps.indexOf(q.step) ?? -1,
    ...(q.type === "pattern" ? { also: q.options.filter((o) => o !== q.lesson).map((o): [string, number] => [o, spotAt(o)]), place: { lesson: PATTERN_PLACE, at: spotAt(PATTERN_PLACE) } } : {}),
  }));
  // A pattern card sorts by its place, so its neighbours never give its answer away.
  const key = (x: { lesson: string; at: number; place?: { lesson: string; at: number } }) => x.place ?? x;
  const siteOrder = <T extends { lesson: string; at: number; place?: { lesson: string; at: number } }>(xs: T[]) =>
    xs
      .map((x, i) => ({ x, i, k: key(x) }))
      .sort((a, b) => rank(a.k.lesson) - rank(b.k.lesson) || a.k.lesson.localeCompare(b.k.lesson) || a.k.at - b.k.at || a.i - b.i)
      .map(({ x }) => x);
  // A lesson's tasks come after its walkthrough, so they count on past its last step, in the lesson's own order.
  const steps = (lesson: string) => lessonsIndex().get(lesson)?.steps.length ?? 0;
  const taskIndex = (c: TaskCardContent) => TASK_LESSONS[c.subject].find((l) => l.id === c.lessonId)!.tasks.findIndex((t) => t.id === c.task.id);
  const tasks = [...taskCards.entries()].map(([card, c]) => ({ card, lesson: c.lessonId, at: steps(c.lessonId) + taskIndex(c), pref: `${TASK_PREFS[c.subject]}${c.lessonId}` }));
  const fresh: FreshEntry[] = siteOrder([...entries.map((q) => ({ card: `q:${q.id}`, lesson: q.lesson, at: q.at, ...(q.also ? { also: q.also } : {}), ...(q.place ? { place: q.place } : {}) })), ...tasks]).map(
    ({ place: _place, ...f }: FreshEntry & { place?: unknown }) => f,
  );
  return (built = {
    fresh,
    learn: learnCards.map((id) => `learn:${id}`),
    walk: subjects.filter((x) => WALK_SUBJECTS.includes(x.id)).flatMap((x) => x.modules.flatMap((m) => m.lessons.filter((l) => isOwn(l, x.id)).map((l) => l.id))),
  });
}

/** The link that opens a lesson at a step: DSA lessons read #id, every other lesson ?step=id. */
export function stepLink(lessonId: string, stepId: string): string {
  const href = lessonsIndex().get(lessonId)?.href ?? "/";
  return href.startsWith("/dsa/") ? `${href}#${stepId}` : `${href}?step=${encodeURIComponent(stepId)}`;
}

/** The link that opens a task lesson at one of its tasks. */
export function taskLink(lessonId: string, taskId: string): string {
  return `${lessonsIndex().get(lessonId)?.href ?? "/"}?task=${encodeURIComponent(taskId)}`;
}

/** The card a card id names (`q:<question>`, `learn:<lesson>/<step>` or `task:<lesson>/<task>`), or null when its content is gone. */
export function toSessionCard(id: string): SessionCard | null {
  if (id.startsWith("q:")) {
    const q = questions.get(id.slice(2));
    const lesson = q && lessonsIndex().get(q.lesson);
    if (!q || !lesson) return null;
    const where = { id, subject: lesson.subject, topic: lesson.topic, lessonId: q.lesson, stepId: q.step, level: q.level, href: stepLink(q.lesson, q.step) };
    // A Find the bug card shows its lesson's code changed, so it carries the resolved listings.
    if (q.type === "bug") return { ...where, content: { kind: "bug", bug: dsaBugCard(q.id)! } };
    // A guided solve's card carries its checkpoints, with the answers that come from the run.
    if (q.type === "guided") return { ...where, content: { kind: "guided", guided: dsaGuidedCard(q.id)! } };
    // A pattern card's options are lesson ids; it shows their topics.
    const question = q.type === "pattern" ? { ...q, options: q.options.map((o) => lessonsIndex().get(o)?.topic ?? o) } : q;
    return { ...where, content: { kind: "question", question } };
  }
  if (id.startsWith("learn:")) {
    const p = predictionCard(id.slice(6));
    const d = p ? null : dsaPredictionCard(id.slice(6));
    const of = p ?? d;
    const lesson = of && lessonsIndex().get(of.lessonId);
    if (!of || !lesson) return null;
    const content: CardContent = p ? { kind: "prediction", prediction: p } : { kind: "dsa", dsa: d! };
    return { id, subject: lesson.subject, topic: lesson.topic, lessonId: of.lessonId, stepId: of.stepId, level: 1, href: stepLink(of.lessonId, of.stepId), content };
  }
  if (id.startsWith("task:")) {
    const t = taskCards.get(id);
    const lesson = t && lessonsIndex().get(t.lessonId);
    if (!t || !lesson) return null;
    return { id, subject: lesson.subject, topic: lesson.topic, lessonId: t.lessonId, stepId: t.task.id, level: TASK_LEVEL, href: taskLink(t.lessonId, t.task.id), content: { kind: "task", task: t } };
  }
  return null;
}

const present = (c: SessionCard | null): c is SessionCard => c !== null;

/** Everything the Practice page and Home's card show, read from this device. */
export async function loadPractice(store: Store, now: Date): Promise<PracticeData> {
  // DSA predictions answered before they were cards get theirs first, so they count below.
  await backfillDsaPredictions(store, now);
  const [available, cards, attempts, progress, newPref] = await Promise.all([store.available(), store.allCards(), store.allAttempts(), store.allProgress(), store.getPref(NEW_PREF, { day: "", count: 0 })]);
  const furthest = furthestByLesson(progress, new Set(practiceIndex().walk));
  const solved = await readSolved(store, practiceIndex());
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
    fresh: freshCards(index, seen, furthest, solved, introduced).map(toSessionCard).filter(present),
    next: nextDue(live, now),
    topics: m.topics,
    subjects: m.subjects,
    weakest: weakest(m.topics),
    cards: soonest.map((c) => toSessionCard(c.questionId)).filter(present),
    // In a topic's own session every pattern card's answer would be that topic, so they stay out.
    topicCards: (lessonId) => [
      ...soonest.filter((c) => c.lessonId === lessonId && !isPattern(c.questionId)).map((c) => toSessionCard(c.questionId)),
      ...index.fresh.filter((f) => f.lesson === lessonId && !isPattern(f.card) && !seen.has(f.card) && f.at >= 0 && unlocked(f, furthest, solved)).map((f) => toSessionCard(f.card)),
    ].filter(present),
    patternCards: index.fresh.filter((f) => isPattern(f.card) && unlocked(f, furthest, solved)).map((f) => toSessionCard(f.card)).filter(present),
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

/** Whether an answer to a card is right. A task card marks itself, by running the answer in its engine. */
export function isRight(card: SessionCard, answer: Answer): boolean {
  if (card.content.kind === "task") throw new Error("A task card is marked by its engine: pass correct to answerCard.");
  if (card.content.kind === "guided") throw new Error("A guided solve is marked by its card, checkpoint by checkpoint: pass correct to answerCard.");
  const c = card.content;
  // A bug card's answer is the line tapped, as "<lang>:<line>": right when it's the changed line in that language.
  if (c.kind === "bug") {
    const [lang, line] = typeof answer === "string" ? answer.split(":") : [];
    return (lang === "ts" || lang === "py") && Number(line) === c.bug.lines[lang].bad;
  }
  return c.kind === "question" ? mark(c.question, answer) : answer === (c.kind === "dsa" ? c.dsa.answer : c.prediction.answer);
}

/**
 * Marks an answer, keeps it as a Practice attempt and reschedules the card. `countNew` counts a first answer to a
 * bank question or task against today's new cards (the "Start review" queue; a topic's session doesn't). A task card
 * passes `correct`, as its engine marked it.
 */
export async function answerCard(store: Store, card: SessionCard, answer: Answer, ms: number, now: Date, countNew = false, given?: boolean): Promise<boolean> {
  const correct = given ?? isRight(card, answer);
  const prev = await store.getCard(card.id);
  await store.addAttempt({ questionId: card.id, source: "practice", answer, correct, ms, at: now.toISOString(), synced: false });
  await store.putCard(schedule(prev, { questionId: card.id, lessonId: card.lessonId, subject: card.subject, topic: card.topic, level: card.level }, correct, now));
  if (!prev && countNew && card.content.kind !== "prediction") {
    const pref = await store.getPref(NEW_PREF, { day: "", count: 0 });
    const today = dayKey(now);
    await store.setPref(NEW_PREF, { day: today, count: (pref.day === today ? pref.count : 0) + 1 });
  }
  return correct;
}
