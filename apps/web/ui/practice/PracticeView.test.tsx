// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { render, screen } from "@testing-library/react";
import { schedule } from "@tintelix/practice";
import { openStore, type Store } from "@tintelix/store";
import { PracticeView } from "./PracticeView";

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
});
