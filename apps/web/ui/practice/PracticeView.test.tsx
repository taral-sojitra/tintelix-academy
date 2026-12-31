// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { schedule } from "@tintelix/practice";
import { openStore, type Store } from "@tintelix/store";
import { PRACTICE_HOME } from "./events";
import { PracticeView } from "./PracticeView";
import { dsaLessons, practiceQuestions } from "@tintelix/content";

const now = new Date(2026, 11, 27, 10);
const yesterday = new Date(2026, 11, 26, 9);

async function withDueCards(store: Store) {
  for (const [id, lessonId, subject, topic] of [
    ["learn:sql-null/not-mumbai", "sql-null", "SQL", "NULL"],
    ["learn:api-json/missing-quote", "api-json", "APIs", "JSON"],
  ] as const) {
    const card = schedule(null, { questionId: id, lessonId, subject, topic, level: 1 }, true, new Date(2026, 11, 20, 9));
    await store.putCard({ ...card, due: yesterday.toISOString() });
    await store.addAttempt({ questionId: id, source: "predict", answer: 0, correct: true, ms: 0, at: now.toISOString(), synced: false });
  }
}

describe("the Practice page", () => {
  it("explains how cards arrive when there are none", async () => {
    render(<PracticeView store={openStore(new IDBFactory())} now={now} />);
    expect(await screen.findByText("No cards yet")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to the lessons" }).getAttribute("href")).toBe("/");
  });

  it("says when answers won't be kept", async () => {
    render(<PracticeView store={openStore(null)} now={now} />);
    expect(await screen.findByText(/Answers won't be kept in this browser/)).toBeTruthy();
  });

  it("the blocked-storage note links to what it means", async () => {
    render(<PracticeView store={openStore(null)} now={now} />);
    const note = await screen.findByText(/Answers won't be kept in this browser/);
    expect(note.querySelector("a")!.textContent).toBe("What this means");
    expect(note.querySelector("a")!.getAttribute("href")).toBe("/progress");
  });

  it("nudges a backup when there's progress and none in 7 days", async () => {
    const nudge = "Your progress is only in this browser. Back it up";
    const store = openStore(new IDBFactory());
    await store.saveStep("sql-select", 1, 4);
    const first = render(<PracticeView store={store} now={now} />);
    const line = await screen.findByText((_, el) => el?.tagName === "P" && el.textContent === nudge);
    expect(line.querySelector("a")!.getAttribute("href")).toBe("/progress");
    first.unmount();

    await store.setPref("backup.last", new Date(now.getTime() - 86_400_000).toISOString());
    const second = render(<PracticeView store={store} now={now} />);
    await screen.findByRole("heading", { level: 1, name: "Practice" });
    await screen.findByText("No cards yet").catch(() => null);
    expect(screen.queryByText((_, el) => el?.tagName === "P" && el.textContent === nudge)).toBeNull();
    second.unmount();

    render(<PracticeView store={openStore(new IDBFactory())} now={now} />);
    expect(await screen.findByText("No cards yet")).toBeTruthy();
    expect(screen.queryByText((_, el) => el?.tagName === "P" && el.textContent === nudge)).toBeNull();
  });

  it("counts due cards and today's new questions on reached steps", async () => {
    const store = openStore(new IDBFactory());
    await withDueCards(store);
    await store.saveStep("latency-percentiles", 5, 6);
    render(<PracticeView store={store} now={now} />);
    expect(await screen.findByText("Due today: 5 cards")).toBeTruthy();
    expect(screen.getByText("3 new from lessons you've reached")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Start review" })).toBeTruthy();
  });

  it("lists mastery only for subjects with answers, and names the weakest topic from 3 answers", async () => {
    const store = openStore(new IDBFactory());
    await withDueCards(store);
    for (const correct of [true, false, false]) await store.addAttempt({ questionId: "learn:sql-null/not-mumbai", source: "practice", answer: 0, correct, ms: 900, at: now.toISOString(), synced: false });
    render(<PracticeView store={store} now={now} />);
    expect(await screen.findByText("Weakest topic: NULL · 50%")).toBeTruthy();
    const subjects = screen.getAllByRole("group").map((g) => g.querySelector("summary")?.textContent);
    expect(subjects).toEqual(["SQL50%", "APIs100%"]);
  });

  it("says when the next card is due when nothing is due today", async () => {
    const store = openStore(new IDBFactory());
    const card = schedule(null, { questionId: "learn:sql-null/not-mumbai", lessonId: "sql-null", subject: "SQL", topic: "NULL", level: 1 }, true, new Date(2026, 11, 20, 9));
    await store.putCard({ ...card, due: new Date(2026, 11, 30, 9).toISOString() });
    render(<PracticeView store={store} now={now} />);
    expect(await screen.findByRole("heading", { name: "Nothing due today" })).toBeTruthy();
    expect(screen.getByText("Next card: in 3 days")).toBeTruthy();
  });

  it("names each topic's button for its topic", async () => {
    const store = openStore(new IDBFactory());
    await withDueCards(store);
    render(<PracticeView store={store} now={now} />);
    expect(await screen.findByRole("button", { name: "Practise NULL" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Practise JSON" })).toBeTruthy();
  });

  it("leaves a session for the overview when the top bar's Practice tab is clicked", async () => {
    const store = openStore(new IDBFactory());
    await withDueCards(store);
    render(<PracticeView store={store} now={now} />);
    fireEvent.click(await screen.findByRole("button", { name: "Start review" }));
    expect(screen.getByRole("heading", { name: "Card 1 of 2" })).toBeTruthy();
    act(() => {
      window.dispatchEvent(new Event(PRACTICE_HOME));
    });
    expect(await screen.findByRole("button", { name: "Start review" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Practice" })).toBeTruthy();
  });

  describe("the Spot the pattern drill", () => {
    const four = ["dsa-hashing", "dsa-two-pointers", "dsa-binary-search", "dsa-sliding-window"];
    const reach = async (store: Store) => {
      for (const id of four) {
        const steps = dsaLessons.find((l) => l.id === id)!.steps;
        await store.saveStep(id, steps.findIndex((s) => s.part === "spot"), steps.length);
      }
    };
    const unlockedCount = practiceQuestions.filter((q) => q.type === "pattern" && q.options.every((o) => four.includes(o))).length;

    it("offers the drill once a pattern card is unlocked, and runs it", async () => {
      const store = openStore(new IDBFactory());
      await reach(store);
      render(<PracticeView store={store} now={now} />);
      expect(await screen.findByRole("heading", { name: "Spot the pattern" })).toBeTruthy();
      expect(screen.getByText(`${unlockedCount} problem statements unlocked`, { exact: false })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Practise spotting patterns" }));
      expect(await screen.findByText(`Card 1 of ${unlockedCount}`)).toBeTruthy();
      expect(document.querySelector(".px-card .eyebrow")?.textContent).toBe("DSA · Spot the pattern");
    });

    it("isn't offered before any pattern card is unlocked, though the overview shows", async () => {
      const store = openStore(new IDBFactory());
      await withDueCards(store);
      render(<PracticeView store={store} now={now} />);
      await screen.findByRole("button", { name: "Start review" });
      expect(screen.queryByRole("button", { name: "Practise spotting patterns" })).toBeNull();
    });
  });
});
