// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { schedule } from "@tintelix/practice";
import { openStore } from "@tintelix/store";
import { subjects } from "@tintelix/content";
import { loadPractice, nextCardText, practiceIndex } from "./data";

const now = new Date(2026, 11, 27, 10);

describe("Practice's data", () => {
  it("new questions come in site order, then step order", () => {
    const ids = practiceIndex().questions.map((q) => q.id);
    expect(ids.indexOf("queueing-the-last-few-percent")).toBeLessThan(ids.indexOf("queueing-ninety-busy"));
    const lessonOf = practiceIndex().questions.map((q) => q.lesson);
    expect(lessonOf.lastIndexOf("latency-percentiles")).toBeLessThan(lessonOf.indexOf("queueing"));
  });

  it("puts System Design's questions in its own lesson order, even for lessons other subjects also list", () => {
    const order = subjects.find((x) => x.id === "system-design")!.modules.flatMap((m) => m.lessons.map((l) => l.id));
    const lessons = [...new Set(practiceIndex().questions.map((q) => q.lesson))].filter((id) => order.includes(id));
    expect(lessons).toEqual(order.filter((id) => lessons.includes(id)));
  });

  it("says when the next card is due as tomorrow, in N days, or a date", () => {
    expect(nextCardText(new Date(2026, 11, 28, 9), now)).toBe("tomorrow");
    expect(nextCardText(new Date(2026, 11, 31, 23), now)).toBe("in 4 days");
    expect(nextCardText(new Date(2027, 0, 4, 10), now)).toBe("Monday 4 January");
  });

  it("brings Networks questions after every System Design one", () => {
    const lessons = practiceIndex().questions.map((q) => q.lesson);
    const firstNet = lessons.findIndex((l) => l.startsWith("net-"));
    expect(firstNet).toBeGreaterThan(0);
    expect(lessons.slice(firstNet).every((l) => l.startsWith("net-") || l.startsWith("ms-"))).toBe(true);
  });

  it("brings Microservices questions after every Networks one", () => {
    const lessons = practiceIndex().questions.map((q) => q.lesson);
    const lastNet = lessons.findLastIndex((l) => l.startsWith("net-"));
    const firstMs = lessons.findIndex((l) => l.startsWith("ms-"));
    expect(lastNet).toBeGreaterThan(0);
    if (firstMs !== -1) expect(firstMs).toBeGreaterThan(lastNet);
    expect(lessons.slice(lastNet + 1).every((l) => l.startsWith("ms-"))).toBe(true);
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
