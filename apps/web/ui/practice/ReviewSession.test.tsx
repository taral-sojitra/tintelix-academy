// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { practiceQuestions } from "@tintelix/content";
import { openStore } from "@tintelix/store";
import { toSessionCard } from "./data";
import { ReviewSession } from "./ReviewSession";

const now = new Date(2026, 11, 27, 10);
const card = (id: string) => toSessionCard(`q:${id}`)!;

describe("a review session", () => {
  it("marks each answer, explains it, links the lesson step, then sums up", async () => {
    const store = openStore(new IDBFactory());
    const which = practiceQuestions.find((q) => q.id === "latency-which-number")!;
    render(<ReviewSession cards={[card("latency-which-number"), card("estimation-average-rate")]} store={store} now={() => now} onExit={() => {}} />);
    expect(screen.getByRole("heading", { name: "Card 1 of 2" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "p99, 200 ms" }));
    expect(await screen.findByText("Right.")).toBeTruthy();
    expect(screen.getByText(which.type === "choice" ? which.why : "")).toBeTruthy();
    // The pressed button is now disabled, so focus moves to the verdict, which a screen reader then reads out.
    const verdict = document.activeElement as HTMLElement;
    expect(verdict).not.toBe(document.body);
    expect(verdict.textContent).toMatch(/^Right\. /);
    expect(screen.getByRole("link", { name: "Go to the lesson step" }).getAttribute("href")).toBe("/system-design/latency-percentiles?step=watch-the-tail");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByRole("heading", { name: "Card 2 of 2" })).toBeTruthy();
    // The Next button is gone, so focus moves to the new card rather than back to the page.
    const focused = document.activeElement as HTMLElement;
    expect(focused).not.toBe(document.body);
    expect(screen.getByRole("region", { name: "Review session" }).contains(focused)).toBe(true);
    expect(focused.textContent).toContain(practiceQuestions.find((q) => q.id === "estimation-average-rate")!.prompt);
    fireEvent.change(screen.getByRole("textbox", { name: "Your answer, in a second" }), { target: { value: "1,000" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(await screen.findByText("Right.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Finish" }));
    expect(await screen.findByText("You got 2 of 2 right.")).toBeTruthy();
    // The end screen takes the focus, and says when the next card is due once the saves are done (+3 days for two right answers).
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "You got 2 of 2 right." }));
    expect(await screen.findByText("Next card: in 3 days")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to Practice" }).getAttribute("href")).toBe("/practice");
    await waitFor(async () => expect((await store.allCards()).map((c) => c.questionId).sort()).toEqual(["q:estimation-average-rate", "q:latency-which-number"]));
    expect((await store.allAttempts()).map((a) => [a.source, a.correct])).toEqual([
      ["practice", true],
      ["practice", true],
    ]);
  });

  it("asks again when the box isn't a number, takes a number typed with its unit, and shows units the way they're written", async () => {
    const store = openStore(new IDBFactory());
    render(<ReviewSession cards={[card("estimation-average-rate"), card("latency-fan-out-share")]} store={store} now={() => now} onExit={() => {}} />);
    fireEvent.change(screen.getByRole("textbox", { name: /^Your answer/ }), { target: { value: "lots" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(screen.getByText("Type a number, like 1,000.")).toBeTruthy();
    expect(screen.queryByText(/Right\.|Not quite/)).toBeNull();
    expect(await store.allAttempts()).toEqual([]);
    fireEvent.change(screen.getByRole("textbox", { name: /^Your answer/ }), { target: { value: "926 a second" } });
    expect(screen.queryByText("Type a number, like 1,000.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(await screen.findByText("Right.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.change(screen.getByRole("textbox", { name: /^Your answer/ }), { target: { value: "50%" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(await screen.findByText("Not quite: it's 9.6%.")).toBeTruthy();
  });

  it("ending early counts only the cards answered, and says so when none were", () => {
    const cards = [card("latency-which-number"), card("estimation-average-rate"), card("queueing-evening-fix")];
    const { unmount } = render(<ReviewSession cards={cards} store={openStore(null)} now={() => now} onExit={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "p99, 200 ms" }));
    fireEvent.click(screen.getByRole("button", { name: "End session" }));
    expect(screen.getByText("You got 1 of 1 right.")).toBeTruthy();
    expect(screen.getByText("2 cards weren't answered: they stay due.")).toBeTruthy();
    unmount();
    render(<ReviewSession cards={cards} store={openStore(null)} now={() => now} onExit={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "End session" }));
    expect(screen.getByRole("heading", { name: "No cards answered." })).toBeTruthy();
  });

  it("says what's still due today rather than a later next card, when a session ends early", async () => {
    const store = openStore(new IDBFactory());
    await store.saveStep("latency-percentiles", 5, 6);
    const cards = [card("latency-which-number"), card("latency-fan-out-share"), card("latency-fix-the-tail")];
    render(<ReviewSession cards={cards} store={store} now={() => now} onExit={() => {}} countNew />);
    fireEvent.click(screen.getByRole("button", { name: "p99, 200 ms" }));
    fireEvent.click(screen.getByRole("button", { name: "End session" }));
    expect(await screen.findByText("Still due today: 2 cards")).toBeTruthy();
    expect(screen.queryByText(/^Next card:/)).toBeNull();
  });

  it("shows a prediction card's step, explanation and code", () => {
    render(<ReviewSession cards={[toSessionCard("learn:sql-null/not-mumbai")!]} store={openStore(null)} now={() => now} onExit={() => {}} />);
    expect(screen.getByText("Unknown isn't “not Mumbai”")).toBeTruthy();
    expect(screen.getByText(/WHERE city <> 'Mumbai'/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "18" }));
    expect(screen.getByText(/Not quite/)).toBeTruthy();
  });
});
