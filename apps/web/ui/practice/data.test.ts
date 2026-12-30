// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { gzipSync } from "node:zlib";
import { IDBFactory } from "fake-indexeddb";
import { schedule } from "@tintelix/practice";
import { openStore } from "@tintelix/store";
import { subjects } from "@tintelix/content";
import { answerCard, isRight, loadPractice, nextCardText, practiceIndex, toSessionCard } from "./data";
import { apartFromTheirLessons, countDue, dayKey, freshCards, furthestByLesson, NEW_PREF, unlocked } from "./due";
import { apiLessons, dsaLessons, linuxLessons, practiceQuestions, sqlLessons } from "@tintelix/content";

const now = new Date(2026, 11, 27, 10);
/** The bank questions as the index offers them, in site order. */
const questionsOf = () =>
  practiceIndex()
    .fresh.filter((f) => f.card.startsWith("q:"))
    .map((f) => ({ id: f.card.slice(2), lesson: f.lesson, at: f.at }));

describe("Practice's data", () => {
  it("new questions come in site order, then step order", () => {
    const ids = questionsOf().map((q) => q.id);
    expect(ids.indexOf("queueing-the-last-few-percent")).toBeLessThan(ids.indexOf("queueing-ninety-busy"));
    const lessonOf = questionsOf().map((q) => q.lesson);
    expect(lessonOf.lastIndexOf("latency-percentiles")).toBeLessThan(lessonOf.indexOf("queueing"));
  });

  it("puts System Design's questions in its own lesson order, even for lessons other subjects also list", () => {
    const order = subjects.find((x) => x.id === "system-design")!.modules.flatMap((m) => m.lessons.map((l) => l.id));
    const lessons = [...new Set(questionsOf().map((q) => q.lesson))].filter((id) => order.includes(id));
    expect(lessons).toEqual(order.filter((id) => lessons.includes(id)));
  });

  it("lists the lessons whose questions sit on walkthrough steps: APIs, SQL and Linux", () => {
    const walk = new Set(practiceIndex().walk);
    for (const l of [...apiLessons, ...sqlLessons, ...linuxLessons]) expect(walk.has(l.id), l.id).toBe(true);
    expect(walk.has("caching")).toBe(false);
    expect(walk.has("net-dns")).toBe(false);
  });

  it("reads a walkthrough lesson's progress from its walkthrough step, or its end once every task is done", () => {
    const at = (p: Partial<{ walkStep: number; furthestStep: number; done: boolean }>, id = "api-rest") => ({ lessonId: id, lastStep: 0, furthestStep: 0, done: false, updatedAt: "", ...p });
    const walk = new Set(["api-rest", "api-json", "api-cors"]);
    const m = furthestByLesson([at({ walkStep: 4, furthestStep: 1 }), at({ furthestStep: 2 }, "api-json"), at({ furthestStep: 3, done: true }, "api-cors"), at({ furthestStep: 5 }, "caching")], walk);
    expect(m.get("api-rest")).toBe(4);
    expect(m.get("api-json")).toBe(-1);
    expect(m.get("api-cors")).toBe(Number.POSITIVE_INFINITY);
    expect(m.get("caching")).toBe(5);
  });

  it("counts walkthrough questions by the walkthrough step reached, or a whole lesson once its tasks are done", async () => {
    const store = openStore(new IDBFactory());
    const index = practiceIndex();
    const reached = questionsOf().filter((q) => q.lesson === "api-what-is-an-api" && q.at <= 5).length;
    expect(reached).toBeGreaterThan(0);
    await store.saveWalkStep("api-what-is-an-api", 5);
    expect(await countDue(store, index, now)).toBe(reached);
    expect((await loadPractice(store, now)).fresh).toHaveLength(reached);
    // Every task done counts as walked to the end; a task or two, with no walkthrough step, doesn't.
    const json = apiLessons.find((l) => l.id === "api-json")!;
    const rest = apiLessons.find((l) => l.id === "api-rest")!;
    await store.saveStep(json.id, json.tasks.length - 1, json.tasks.length);
    await store.saveStep(rest.id, 1, rest.tasks.length);
    expect(await countDue(store, index, now)).toBe(reached + 3);
    expect((await loadPractice(store, now)).fresh).toHaveLength(reached + 3);
  });

  it("says when the next card is due as tomorrow, in N days, or a date", () => {
    expect(nextCardText(new Date(2026, 11, 28, 9), now)).toBe("tomorrow");
    expect(nextCardText(new Date(2026, 11, 31, 23), now)).toBe("in 4 days");
    expect(nextCardText(new Date(2027, 0, 4, 10), now)).toBe("Monday 4 January");
  });

  it("keeps each subject's questions together, in the subjects' order on the site", () => {
    const subjectOf = new Map(subjects.flatMap((x) => x.modules.flatMap((m) => m.lessons.filter((l) => !l.home).map((l) => [l.id, x.id] as const))));
    const runs: string[] = [];
    for (const q of questionsOf()) {
      const s = subjectOf.get(q.lesson)!;
      if (runs.at(-1) !== s) runs.push(s);
    }
    expect(new Set(runs).size, runs.join(" ")).toBe(runs.length);
    const order: string[] = subjects.map((x) => x.id);
    expect(runs).toEqual([...runs].sort((x, y) => order.indexOf(x) - order.indexOf(y)));
    expect(runs.slice(0, 2)).toEqual(["system-design", "networks"]);
  });

  it("cards whose content is gone are left out", async () => {
    const store = openStore(new IDBFactory());
    const gone = schedule(null, { questionId: "q:gone-question", lessonId: "caching", subject: "System Design", topic: "Caching", level: 1 }, true, now);
    await store.putCard({ ...gone, due: new Date(2026, 11, 30, 10).toISOString() });
    for (const correct of [true, false, false]) {
      await store.addAttempt({ questionId: "q:gone-question", source: "practice", answer: 0, correct, ms: 0, at: now.toISOString(), synced: false });
    }
    const data = await loadPractice(store, now);
    expect(data.next).toBeNull();
    expect(data.subjects.map((s) => s.subject)).not.toContain("System Design");
    expect(data.weakest).toBeNull();
    expect(data.cards).toEqual([]);
    expect(data.topicCards("caching")).toEqual([]);
  });
});

describe("solved SQL tasks in Practice", () => {
  const select = sqlLessons.find((l) => l.slug === "select")!;
  const [t1, t2] = select.tasks;
  const card = (t: { id: string }) => `task:${select.id}/${t.id}`;

  it("offers a solved SQL task as a new card once it's solved, in site order after its lesson's questions", async () => {
    const store = openStore(new IDBFactory());
    expect((await loadPractice(store, now)).fresh.map((c) => c.id)).not.toContain(card(t1!));
    await store.setPref(`sql-tasks:${select.id}`, [t1!.id]);
    expect((await loadPractice(store, now)).fresh.map((c) => c.id)).toEqual([card(t1!)]);
    expect(await countDue(store, practiceIndex(), now)).toBe(1);
    const order = practiceIndex().fresh;
    const lastQuestion = order.reduce((at, f, i) => (f.lesson === select.id && f.card.startsWith("q:") ? i : at), -1);
    expect(lastQuestion).toBeGreaterThan(-1);
    expect(order.findIndex((f) => f.card === card(t1!))).toBe(lastQuestion + 1);
  });

  it("shares the daily new limit between questions and tasks", async () => {
    const store = openStore(new IDBFactory());
    await store.setPref(`sql-tasks:${select.id}`, [t1!.id, t2!.id]);
    await store.setPref(NEW_PREF, { day: dayKey(now), count: 9 });
    expect((await loadPractice(store, now)).fresh.map((c) => c.id)).toEqual([card(t1!)]);
    expect(await countDue(store, practiceIndex(), now)).toBe(1);
  });

  it("never offers a solved id whose task no longer exists", async () => {
    const store = openStore(new IDBFactory());
    await store.setPref(`sql-tasks:${select.id}`, ["gone", t1!.id]);
    expect((await loadPractice(store, now)).fresh.map((c) => c.id)).toEqual([card(t1!)]);
    expect(await countDue(store, practiceIndex(), now)).toBe(1);
    expect(toSessionCard(`task:${select.id}/gone`)).toBeNull();
  });

  it("makes a task card that links to the lesson's task", () => {
    const c = toSessionCard(card(t1!))!;
    expect(c).toMatchObject({ lessonId: select.id, level: 2, href: `/sql/select?task=${t1!.id}` });
    expect(c.content.kind).toBe("task");
    if (c.content.kind !== "task") return;
    expect(c.content.task).toMatchObject({ subject: "sql", lessonId: select.id, slug: "select", title: select.title, task: t1 });
    const paged = sqlLessons.find((l) => l.slug === "limit-offset")!;
    const setupCard = toSessionCard(`task:${paged.id}/${paged.tasks[0]!.id}`)!;
    expect(setupCard.content.kind === "task" && setupCard.content.task.subject === "sql" && setupCard.content.task.setup).toBe(paged.setup);
  });

  it("takes a task card's mark from the card, and counts its first answer as new", async () => {
    const store = openStore(new IDBFactory());
    const c = toSessionCard(card(t1!))!;
    expect(await answerCard(store, c, "SELECT 1", 900, now, true, false)).toBe(false);
    const [a] = await store.allAttempts();
    expect(a).toMatchObject({ questionId: card(t1!), source: "practice", answer: "SELECT 1", correct: false });
    expect(await store.getCard(card(t1!))).toMatchObject({ level: 2, lessonId: select.id });
    expect(await store.getPref(NEW_PREF, { day: "", count: 0 })).toEqual({ day: dayKey(now), count: 1 });
    expect(await answerCard(store, c, t1!.solution, 900, now, true, true)).toBe(true);
    expect(await store.getPref(NEW_PREF, { day: "", count: 0 })).toEqual({ day: dayKey(now), count: 1 });
  });

  it("adds a lesson's unseen solved tasks to its topic's session", async () => {
    const store = openStore(new IDBFactory());
    await store.setPref(`sql-tasks:${select.id}`, [t2!.id]);
    expect((await loadPractice(store, now)).topicCards(select.id).map((c) => c.id)).toEqual([card(t2!)]);
  });
});

describe("solved API tasks in Practice", () => {
  const first = apiLessons.find((l) => l.slug === "what-is-an-api")!;
  const t1 = first.tasks[0]!;

  it("offers a solved API task as a new card, linking to /apis/<slug>?task=", async () => {
    const store = openStore(new IDBFactory());
    await store.setPref(`api-tasks:${first.id}`, [t1.id]);
    expect((await loadPractice(store, now)).fresh.map((c) => c.id)).toEqual([`task:${first.id}/${t1.id}`]);
    expect(await countDue(store, practiceIndex(), now)).toBe(1);
    const c = toSessionCard(`task:${first.id}/${t1.id}`)!;
    expect(c).toMatchObject({ level: 2, href: `/apis/what-is-an-api?task=${t1.id}` });
    expect(c.content.kind === "task" && c.content.task.subject).toBe("api");
  });

  it("makes an API task card carry its lesson's shop options", () => {
    const keyed = apiLessons.find((l) => l.shop?.apiKeys)!;
    const c = toSessionCard(`task:${keyed.id}/${keyed.tasks[0]!.id}`)!;
    expect(c.content.kind === "task" && c.content.task.subject === "api" && c.content.task.shop).toEqual(keyed.shop);
  });
});

describe("solved Linux tasks in Practice", () => {
  it("offers a solved Linux task as a new card, linking to /linux/<slug>?task=", async () => {
    const store = openStore(new IDBFactory());
    await store.setPref("linux-tasks:linux-file-system", ["go-to-tmp"]);
    expect((await loadPractice(store, now)).fresh.map((c) => c.id)).toEqual(["task:linux-file-system/go-to-tmp"]);
    expect(await countDue(store, practiceIndex(), now)).toBe(1);
    const c = toSessionCard("task:linux-file-system/go-to-tmp")!;
    expect(c).toMatchObject({ level: 2, href: "/linux/file-system?task=go-to-tmp" });
    expect(c.content.kind === "task" && c.content.task.subject).toBe("linux");
  });

  it("makes a Linux task card carry its lesson's start state", () => {
    const started = linuxLessons.find((l) => l.start)!;
    const c = toSessionCard(`task:${started.id}/${started.tasks[0]!.id}`)!;
    expect(c.content.kind === "task" && c.content.task.subject === "linux" && c.content.task.start).toEqual(started.start);
  });
});

describe("the index Home carries", () => {
  // 22 KB, not PR 1's 28 KB: PR 2 slimmed the index, and the bound keeps that, with room for more tasks.
  // 16 KB: listing only the cards that are never new (lesson predictions), not every card id again, left ~6 KB of room
  // for the DSA question types still to come.
  it("keeps Home's index under 16 KB gzipped, with every API and Linux task in it and no card listed twice", () => {
    const index = practiceIndex();
    expect(index.fresh.filter((f) => f.pref?.startsWith("api-tasks:")).length).toBe(apiLessons.reduce((n, l) => n + l.tasks.length, 0));
    expect(index.fresh.filter((f) => f.pref?.startsWith("linux-tasks:")).length).toBe(linuxLessons.reduce((n, l) => n + l.tasks.length, 0));
    expect(Object.keys(index).sort()).toEqual(["fresh", "learn", "walk"]);
    expect(index.fresh.filter((f) => "place" in f).map((f) => f.card)).toEqual([]);
    const fresh = new Set(index.fresh.map((f) => f.card));
    expect(index.learn.filter((c) => fresh.has(c))).toEqual([]);
    expect(gzipSync(JSON.stringify(index)).length).toBeLessThan(16_000);
  });

  it("counts a due prediction card on Home, and ignores a due card whose content is gone", async () => {
    const store = openStore(new IDBFactory());
    for (const questionId of ["learn:sql-null/not-mumbai", "q:no-such-question"])
      await store.putCard(schedule(null, { questionId, lessonId: "sql-null", subject: "SQL", topic: "NULL", level: 1 }, false, new Date(2026, 11, 20, 10)));
    expect(await countDue(store, practiceIndex(), now)).toBe(1);
  });
});

describe("Spot the pattern cards in Practice", () => {
  const spotAt = (id: string) => dsaLessons.find((l) => l.id === id)!.steps.findIndex((s) => s.part === "spot");
  const stepsOf = (id: string) => dsaLessons.find((l) => l.id === id)!.steps.length;
  const patterns = practiceQuestions.filter((q) => q.type === "pattern");
  // spot-01's options: Hashing (its answer), Two pointers, Binary search and Sliding window.
  const four = ["dsa-hashing", "dsa-two-pointers", "dsa-binary-search", "dsa-sliding-window"];
  const reach = async (store: ReturnType<typeof openStore>, ids: string[]) => {
    for (const id of ids) await store.saveStep(id, spotAt(id), stepsOf(id));
  };
  const within = (ids: string[]) => patterns.filter((q) => q.type === "pattern" && q.options.every((o) => ids.includes(o))).map((q) => `q:${q.id}`);

  it("keeps a pattern card locked until every lesson its options name has reached its spot step", () => {
    const entry = practiceIndex().fresh.find((f) => f.card === "q:spot-01")!;
    const furthest = (ids: string[]) => new Map(ids.map((id) => [id, spotAt(id)]));
    expect(unlocked(entry, furthest(["dsa-hashing"]), new Map())).toBe(false);
    expect(unlocked(entry, furthest(four.slice(0, 3)), new Map())).toBe(false);
    expect(unlocked(entry, furthest(four), new Map())).toBe(true);
    expect(unlocked(entry, new Map([...furthest(four), ["dsa-sliding-window", spotAt("dsa-sliding-window") - 1]]), new Map())).toBe(false);
  });

  it("puts new pattern cards after every lesson 2–22 card, at lesson 23's spot step, in the bank's order", () => {
    const fresh = practiceIndex().fresh.map((f) => f.card);
    const ids = new Set(patterns.map((q) => `q:${q.id}`));
    const pattern = fresh.filter((c) => ids.has(c));
    expect(pattern).toEqual(patterns.map((q) => `q:${q.id}`));
    const lessons2to22 = new Set(dsaLessons.slice(1, 22).map((l) => l.id));
    const lastLessonCard = Math.max(...practiceIndex().fresh.flatMap((f, i) => (lessons2to22.has(f.lesson) && !ids.has(f.card) ? [i] : [])));
    expect(fresh.indexOf(pattern[0]!)).toBeGreaterThan(lastLessonCard);
    // Lesson 23's own questions up to its spot step come first; those after it (none today) would follow.
    const lesson23 = practiceIndex().fresh.filter((f) => f.lesson === "dsa-spotting-patterns" && f.at <= spotAt("dsa-spotting-patterns")).map((f) => fresh.indexOf(f.card));
    expect(Math.max(...lesson23)).toBeLessThan(fresh.indexOf(pattern[0]!));
  });

  it("moves a pattern card away from its own lesson's cards, and leaves it where nothing else fits", () => {
    const c = (lesson: string, pattern = false) => ({ lesson, ...(pattern ? { also: [] as [string, number][] } : {}), name: `${pattern ? "p" : ""}${lesson}` });
    const names = (xs: ReturnType<typeof c>[]) => apartFromTheirLessons(xs).map((x) => x.name);
    expect(names([c("a"), c("b"), c("b", true), c("b", true)])).toEqual(["pb", "a", "pb", "b"]);
    // Nothing before it is fine: the card it would follow comes after it instead.
    expect(names([c("a"), c("a", true)])).toEqual(["pa", "a"]);
    // Only same-answer pattern cards: nowhere fits, so they stay as they are.
    expect(names([c("a", true), c("a", true), c("a", true)])).toEqual(["pa", "pa", "pa"]);
  });

  it("never queues a new pattern card straight after a card of its own lesson, for a learner taking DSA in order", () => {
    // That card's eyebrow names the answer, and so does a pattern card with the same answer once it's answered.
    const index = practiceIndex();
    const entry = new Map(index.fresh.map((f) => [f.card, f]));
    const seen = new Set<string>();
    const furthest = new Map<string, number>();
    const problems: string[] = [];
    let patternsMet = 0;
    for (const l of dsaLessons.slice(0, 22)) {
      furthest.set(l.id, l.steps.length - 1);
      for (let day = 0; day < 30; day++) {
        const batch = freshCards(index, seen, furthest, new Map(), 0);
        if (!batch.length) break;
        batch.forEach((c, i) => {
          const e = entry.get(c)!;
          if (e.also) patternsMet++;
          if (e.also && i > 0 && entry.get(batch[i - 1]!)!.lesson === e.lesson) problems.push(`after ${l.id}: ${batch[i - 1]} then ${c}`);
          seen.add(c);
        });
      }
    }
    expect(problems).toEqual([]);
    expect(patternsMet).toBe(42);
  });

  it("shows a pattern card's options as lesson topics, counts it towards its own lesson, and links to its pattern card", () => {
    const c = toSessionCard("q:spot-01")!;
    expect(c.content.kind === "question" && c.content.question.type === "pattern" && c.content.question.options).toEqual(["Hashing", "Two pointers", "Binary search", "Sliding window"]);
    expect([c.topic, c.lessonId, c.href]).toEqual(["Hashing", "dsa-hashing", "/dsa/hashing#spot"]);
  });

  it("leaves pattern cards out of a topic's session, new or due", async () => {
    const store = openStore(new IDBFactory());
    await reach(store, four);
    await answerCard(store, toSessionCard("q:spot-16")!, 1, 900, new Date(2026, 11, 20, 10));
    const data = await loadPractice(store, now);
    const ids = new Set(patterns.map((q) => `q:${q.id}`));
    for (const id of four) expect(data.topicCards(id).map((c) => c.id).filter((c) => ids.has(c)), id).toEqual([]);
    expect(data.topicCards("dsa-hashing").length).toBeGreaterThan(0);
  });

  it("offers every unlocked pattern card, seen or new, as the drill", async () => {
    const store = openStore(new IDBFactory());
    expect((await loadPractice(store, now)).patternCards).toEqual([]);
    await reach(store, four);
    await answerCard(store, toSessionCard("q:spot-16")!, 1, 900, new Date(2026, 11, 20, 10));
    const drill = (await loadPractice(store, now)).patternCards.map((c) => c.id);
    expect(drill.sort()).toEqual(within(four).sort());
    expect(drill).toContain("q:spot-16");
  });
});

describe("DSA prediction cards", () => {
  it("makes a DSA prediction's card with its run, preset and anchor, marked by its option", () => {
    const c = toSessionCard("learn:dsa-two-pointers/inward")!;
    expect(c).toMatchObject({ subject: "DSA", topic: "Two pointers", lessonId: "dsa-two-pointers", stepId: "inward", level: 1, href: "/dsa/two-pointers#inward" });
    expect(c.content.kind === "dsa" && c.content.dsa).toMatchObject({ run: "pattern", preset: "example", at: { site: "check", nth: 1 }, answer: 0 });
    expect([isRight(c, 0), isRight(c, 1)]).toEqual([true, false]);
  });
});

describe("Find the bug cards in Practice", () => {
  const lessonOf = (id: string) => dsaLessons.find((l) => l.id === id)!;
  const stepAt = (lesson: string, step: string) => lessonOf(lesson).steps.findIndex((s) => s.id === step);

  it("makes a bug card on the step that shows its code, counted towards its topic", () => {
    const c = toSessionCard("q:bug-two-pointers")!;
    expect(c).toMatchObject({ subject: "DSA", topic: "Two pointers", lessonId: "dsa-two-pointers", stepId: "inward", level: 2, href: "/dsa/two-pointers#inward" });
    expect(c.content.kind === "bug" && c.content.bug).toMatchObject({ run: "pattern", label: "1, 3, 4, 6 → 8", lines: { ts: { bad: 4 }, py: { bad: 3 } } });
  });

  it("marks the bad line right in either language, and anything else wrong", () => {
    const c = toSessionCard("q:bug-two-pointers")!;
    expect([isRight(c, "ts:4"), isRight(c, "py:3"), isRight(c, "ts:3"), isRight(c, "py:4"), isRight(c, "ts:5"), isRight(c, 4), isRight(c, "rust:4")]).toEqual([true, true, false, false, false, false, false]);
  });

  it("offers a bug card once its step is reached, and in its topic's session", async () => {
    const index = practiceIndex();
    expect(index.fresh.find((f) => f.card === "q:bug-two-pointers")).toEqual({ card: "q:bug-two-pointers", lesson: "dsa-two-pointers", at: stepAt("dsa-two-pointers", "inward") });
    const store = openStore(new IDBFactory());
    expect((await loadPractice(store, now)).topicCards("dsa-two-pointers").map((c) => c.id)).not.toContain("q:bug-two-pointers");
    const lesson = lessonOf("dsa-two-pointers");
    await store.saveStep(lesson.id, stepAt(lesson.id, "inward"), lesson.steps.length);
    expect((await loadPractice(store, now)).topicCards(lesson.id).map((c) => c.id)).toContain("q:bug-two-pointers");
  });

  it("makes a card for each of the 21 bugs", () => {
    const bugs = practiceQuestions.filter((q) => q.type === "bug");
    expect(bugs).toHaveLength(21);
    for (const q of bugs) expect(toSessionCard(`q:${q.id}`)?.content.kind, q.id).toBe("bug");
  });
});

describe("guided solve cards in Practice", () => {
  const stepAt = (lesson: string, step: string) => dsaLessons.find((l) => l.id === lesson)!.steps.findIndex((s) => s.id === step);

  it("makes a guided solve card on its lesson's practice step, at level 3, counted towards its topic", () => {
    const c = toSessionCard("q:guided-two-pointers")!;
    expect(c).toMatchObject({ subject: "DSA", topic: "Two pointers", lessonId: "dsa-two-pointers", stepId: "practice", level: 3, href: "/dsa/two-pointers#practice" });
    expect(c.content.kind === "guided" && c.content.guided).toMatchObject({ run: "pattern", problem: { slug: "two-sum-ii-input-array-is-sorted" } });
  });

  it("leaves the marking to the card, and keeps the seven answers it passes", async () => {
    const c = toSessionCard("q:guided-two-pointers")!;
    expect(() => isRight(c, [])).toThrow("marked by its card");
    const store = openStore(new IDBFactory());
    const answers = ["0", "0,1", "0", "2", "0", "ts:0,1,2,3,4", "0"];
    await answerCard(store, c, answers, 120_000, now, false, true);
    expect((await store.allAttempts()).map((a) => [a.questionId, a.answer, a.correct])).toEqual([["q:guided-two-pointers", answers, true]]);
  });

  it("offers a guided solve once its practice step is reached", () => {
    expect(practiceIndex().fresh.find((f) => f.card === "q:guided-two-pointers")).toEqual({ card: "q:guided-two-pointers", lesson: "dsa-two-pointers", at: stepAt("dsa-two-pointers", "practice") });
  });

  it("makes a card for each of the 21 guided solves", () => {
    const guided = practiceQuestions.filter((q) => q.type === "guided");
    expect(guided).toHaveLength(21);
    for (const q of guided) expect(toSessionCard(`q:${q.id}`)?.content.kind, q.id).toBe("guided");
  });
});
