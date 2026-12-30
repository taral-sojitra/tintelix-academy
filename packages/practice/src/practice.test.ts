import type { Question } from "@tintelix/schema";
import type { Attempt, CardState } from "@tintelix/store";
import { dueToday, mark, mastery, nextDue, parseNumber, pickNew, schedule, weakest } from "./index";

const base = { lesson: "caching", step: "fix", level: 1 as const, prompt: "?" };
const choice: Question = { ...base, id: "c", type: "choice", options: ["a", "b", "c"], answer: 1, why: "b" };
const tradeoff: Question = { ...base, id: "t", type: "tradeoff", options: [{ text: "SQL", why: "joins" }, { text: "NoSQL", why: "scale" }], answer: 0 };
const num: Question = { ...base, id: "n", type: "number", answer: 400, why: "math" };
const order: Question = { ...base, id: "o", type: "order", items: ["DNS", "TCP", "TLS", "HTTP"], why: "layers" };

const meta = (questionId: string, topic = "Caching", level = 1) => ({ questionId, lessonId: "caching", subject: "System Design", topic, level });
const at = (y: number, m: number, d: number, h = 10, min = 0) => new Date(y, m - 1, d, h, min);

/** Runs `fn` with the process in time zone `tz`, then puts TZ back exactly as it was, unset included. */
function inTimeZone(tz: string, fn: () => void) {
  const saved = process.env.TZ;
  process.env.TZ = tz;
  try {
    fn();
  } finally {
    if (saved === undefined) delete process.env.TZ;
    else process.env.TZ = saved;
  }
}
const card = (questionId: string, due: Date, topic = "Caching", level = 1): CardState => ({ ...meta(questionId, topic, level), due: due.toISOString(), stability: 1, difficulty: 5, elapsedDays: 0, scheduledDays: 1, reps: 1, lapses: 0, state: 2, lastReview: null });
const attempt = (questionId: string, correct: boolean, when: Date, source: Attempt["source"] = "practice"): Attempt => ({ questionId, source, answer: 0, correct, ms: 1000, at: when.toISOString(), synced: false });

describe("marking", () => {
  it("marks a pattern answer right only at its index", () => {
    const q: Question = { id: "spot-01", lesson: "l", step: "s", level: 2, prompt: "?", type: "pattern", options: ["a", "b", "c", "d"], answer: 2, signal: "s" };
    expect([0, 1, 2, 3].map((i) => mark(q, i))).toEqual([false, false, true, false]);
  });

  it("marks each type", () => {
    expect([mark(choice, 1), mark(choice, 0), mark(tradeoff, 0), mark(tradeoff, 1)]).toEqual([true, false, true, false]);
    expect(["300", "500", "400", "299", "501", "", "abc"].map((a) => mark(num, a))).toEqual([true, true, true, false, false, false, false]);
    expect(mark(order, ["DNS", "TCP", "TLS", "HTTP"])).toBe(true);
    expect(mark(order, ["TCP", "DNS", "TLS", "HTTP"])).toBe(false);
  });

  it("parses numbers people type", () => {
    expect([parseNumber("1,000"), parseNumber(" 42 "), parseNumber("1e6"), parseNumber("2.5")]).toEqual([1000, 42, 1e6, 2.5]);
    expect([parseNumber(""), parseNumber("abc"), parseNumber("   ")]).toEqual([null, null, null]);
  });

  it("reads a number typed with its unit or an 'about' sign, and still refuses words", () => {
    expect([parseNumber("99.5%", "%"), parseNumber("9.6 %", "%"), parseNumber("100ms", "ms"), parseNumber("100 ms", "ms")]).toEqual([99.5, 9.6, 100, 100]);
    expect([parseNumber("926/s", "a second"), parseNumber("926 a second", "a second"), parseNumber("~926"), parseNumber("≈ 1,000")]).toEqual([926, 926, 926, 1000]);
    // A rupee amount typed the way the question writes it.
    expect([parseNumber("₹6,571", "rupees"), parseNumber("₹ 6571"), parseNumber("6,571 rupees", "rupees"), parseNumber("~₹6,571")]).toEqual([6571, 6571, 6571, 6571]);
    expect([parseNumber("12 apples", "%"), parseNumber("%", "%"), parseNumber("ms")]).toEqual([null, null, null]);
    const pct = { id: "p", lesson: "l", step: "s", level: 1, prompt: "?", type: "number", answer: 99.5, unit: "%", why: "w" } as const;
    expect([mark(pct, "99.5%"), mark(pct, "99.5 %"), mark(pct, "50%")]).toEqual([true, true, false]);
  });
});

describe("scheduling", () => {
  it("never brings a card back the same day across a clock change", () => {
    inTimeZone("America/New_York", () => {
      // 1 Nov 2026 has 25 hours in New York, so "a day later" from 00:30 is 23:30 the same day.
      const wrong = schedule(null, meta("q:a"), false, new Date(2026, 10, 1, 0, 30));
      expect(new Date(wrong.due).getTime()).toBeGreaterThanOrEqual(new Date(2026, 10, 2).getTime());
    });
  });

  it("puts an unset time zone back as unset, not as the text \"undefined\"", () => {
    const saved = process.env.TZ;
    delete process.env.TZ;
    try {
      inTimeZone("America/New_York", () => undefined);
      expect(process.env.TZ).toBeUndefined();
    } finally {
      if (saved === undefined) delete process.env.TZ;
      else process.env.TZ = saved;
    }
  });

  it("never brings a card back the same day", () => {
    const now = at(2026, 12, 27, 10);
    const right = schedule(null, meta("q:a"), true, now);
    const wrong = schedule(null, meta("q:a"), false, now);
    const midnight = at(2026, 12, 28, 0).getTime();
    expect(new Date(right.due).getTime()).toBeGreaterThanOrEqual(midnight);
    expect(new Date(wrong.due).getTime()).toBeGreaterThanOrEqual(midnight);
    expect(new Date(wrong.due).getTime()).toBeLessThanOrEqual(new Date(right.due).getTime());
    expect(right).toMatchObject({ questionId: "q:a", topic: "Caching", reps: 1, lastReview: now.toISOString() });
  });

  it("builds on the card it was given", () => {
    const now = at(2026, 12, 27, 10);
    const first = schedule(null, meta("q:a"), true, now);
    const second = schedule(first, meta("q:a"), true, new Date(first.due));
    expect(second.reps).toBe(2);
    expect(new Date(second.due).getTime()).toBeGreaterThan(new Date(first.due).getTime());
  });
});

describe("due cards", () => {
  it("counts a card as due until local midnight", () => {
    const now = at(2026, 12, 27, 10);
    const cards = [card("late", at(2026, 12, 27, 23, 59)), card("old", at(2026, 12, 26, 8)), card("tomorrow", at(2026, 12, 28, 0, 30))];
    expect(dueToday(cards, now).map((c) => c.questionId)).toEqual(["old", "late"]);
    expect(nextDue([cards[2]!], now)?.getTime()).toBe(at(2026, 12, 28, 0, 30).getTime());
    expect(nextDue([], now)).toBeNull();
  });

  it("picks at most the day's new questions, in order", () => {
    const qs = Array.from({ length: 15 }, (_, i): Question => ({ ...choice, id: `q${i}` }));
    expect(pickNew(qs, new Set(), () => true, 4).map((q) => q.id)).toEqual(["q0", "q1", "q2", "q3", "q4", "q5"]);
    expect(pickNew(qs, new Set(["q:q0"]), (q) => q.id !== "q1", 8).map((q) => q.id)).toEqual(["q2", "q3"]);
    expect(pickNew(qs, new Set(), () => true, 12)).toEqual([]);
  });

  it("counts a card as seen by the id cardOf gives", () => {
    const qs = Array.from({ length: 3 }, (_, i): Question => ({ ...choice, id: `q${i}` }));
    const cardOf = (q: Question) => (q.id === "q0" ? "task:lesson/q0" : `q:${q.id}`);
    expect(pickNew(qs, new Set(["task:lesson/q0", "q:q1"]), () => true, 0, 10, cardOf).map((q) => q.id)).toEqual(["q2"]);
  });
});

describe("mastery", () => {
  const now = at(2026, 12, 27, 10);

  it("weights mastery by recency and level", () => {
    const cards = [card("q:a", now), card("q:b", now)];
    const recentRightOldWrong = mastery([attempt("q:a", true, now), attempt("q:b", false, at(2026, 12, 13, 10))], cards, now);
    expect(recentRightOldWrong.topics).toEqual([{ subject: "System Design", topic: "Caching", lessonId: "caching", pct: 67, answers: 2 }]);
    const harder = mastery([attempt("q:a", true, now), attempt("q:b", false, at(2026, 12, 13, 10))], [card("q:a", now), card("q:b", now, "Caching", 2)], now);
    expect(harder.topics[0]!.pct).toBe(50);
  });

  it("gives a subject the answer-weighted mean of its topics", () => {
    const cards = [card("q:a", now, "Caching"), card("q:b", now, "CDN"), card("q:c", now, "CDN"), card("q:d", now, "CDN")];
    const m = mastery([attempt("q:a", true, now), attempt("q:b", true, now), attempt("q:c", false, now), attempt("q:d", false, now)], cards, now);
    expect(m.subjects).toEqual([{ subject: "System Design", pct: 50, answers: 4 }]);
  });

  it("counts reviews only: Practice answers and a prediction's first lesson answer", () => {
    const cards = [card("learn:sql-having/both", now)];
    const once = mastery([attempt("learn:sql-having/both", true, now, "predict")], cards, now);
    const again = mastery([attempt("learn:sql-having/both", true, now, "predict"), attempt("learn:sql-having/both", false, now, "predict")], cards, now);
    expect(again.topics).toEqual(once.topics);
    expect(mastery([attempt("q:none", true, now)], cards, now).topics).toEqual([]);
  });

  it("names the weakest topic among those with 3 answers or more", () => {
    const t = (topic: string, pct: number, answers: number) => ({ subject: "System Design", topic, lessonId: topic, pct, answers });
    expect(weakest([t("Caching", 40, 2), t("CDN", 60, 3), t("Sharding", 55, 5)])?.topic).toBe("Sharding");
    expect(weakest([t("Caching", 40, 2)])).toBeNull();
  });
});
