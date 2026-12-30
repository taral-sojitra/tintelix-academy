// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { apiLessons, dsaGuidedCard, practiceQuestions, sqlLessons } from "@tintelix/content";
import type { Checked } from "@tintelix/sql";
import { vi } from "vitest";
import { SqlClient, type WorkerLike } from "../sql/client";
import { openStore } from "@tintelix/store";
import { toSessionCard } from "./data";
import { answerRight } from "./guided.testutil";
import { ReviewSession } from "./ReviewSession";

// CodeMirror needs a real browser; a textarea stands in.
vi.mock("../sql/QueryEditor", () => ({
  QueryEditor: ({ value, onChange, lang }: { value: string; onChange: (v: string) => void; lang?: string }) => <textarea aria-label={lang === "http" ? "HTTP request" : "SQL query"} value={value} onChange={(e) => onChange(e.target.value)} />,
}));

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
    fireEvent.change(screen.getByRole("textbox", { name: "Your answer (per second)" }), { target: { value: "1,000" } });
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

describe("a review session with a SQL task card", () => {
  const select = sqlLessons.find((l) => l.slug === "select")!;
  const t1 = select.tasks[0]!;
  const passed: Checked = { run: { ok: true, result: { columns: ["n"], rows: [[1]] }, command: "SELECT", rowCount: 1, ms: 1 }, feedback: { ok: true } };
  const fake = () => {
    const client = { ready: vi.fn(async () => true), check: vi.fn(async () => passed), setSetup: vi.fn(), setTransactions: vi.fn(), dispose: vi.fn() };
    return { client, make: vi.fn(() => client as unknown as SqlClient) };
  };
  const taskCard = () => toSessionCard(`task:${select.id}/${t1.id}`)!;

  it("runs a SQL task card, records the card's own mark, and links to the lesson task", async () => {
    const store = openStore(new IDBFactory());
    const f = fake();
    render(<ReviewSession cards={[taskCard()]} store={store} now={() => now} onExit={() => {}} makeSqlClient={f.make} />);
    fireEvent.change(screen.getByRole("textbox", { name: "SQL query" }), { target: { value: t1.solution } });
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(await screen.findByText("Solved.", { exact: false })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to the lesson task" }).getAttribute("href")).toBe(`/sql/select?task=${t1.id}`);
    await waitFor(async () => expect((await store.allAttempts()).map((a) => [a.questionId, a.correct, a.answer])).toEqual([[`task:${select.id}/${t1.id}`, true, t1.solution]]));
    fireEvent.click(screen.getByRole("button", { name: "Finish" }));
    expect(await screen.findByText("You got 1 of 1 right.")).toBeTruthy();
  });

  it("stops every database it started when the session ends or unmounts", async () => {
    const store = openStore(new IDBFactory());
    const f = fake();
    const view = render(<ReviewSession cards={[taskCard()]} store={store} now={() => now} onExit={() => {}} makeSqlClient={f.make} />);
    await waitFor(() => expect(f.make).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "End session" }));
    await waitFor(() => expect(f.client.dispose).toHaveBeenCalledTimes(1));
    view.unmount();
    const g = fake();
    const again = render(<ReviewSession cards={[taskCard()]} store={store} now={() => now} onExit={() => {}} makeSqlClient={g.make} />);
    await waitFor(() => expect(g.make).toHaveBeenCalledTimes(1));
    again.unmount();
    expect(g.client.dispose).toHaveBeenCalledTimes(1);
  });
});

describe("a review session's task card engines", () => {
  const select = sqlLessons.find((l) => l.slug === "select")!;
  const t1 = select.tasks[0]!;
  const taskCard = () => toSessionCard(`task:${select.id}/${t1.id}`)!;

  it("stops a database that's still starting when the session ends, and never marks the card afterwards", async () => {
    const store = openStore(new IDBFactory());
    const workers: { terminated: boolean; warm?: () => void }[] = [];
    const make = () =>
      new SqlClient(() => {
        const w = {
          terminated: false,
          warm: undefined as (() => void) | undefined,
          onmessage: null as ((e: MessageEvent) => void) | null,
          postMessage(m: { id: number; op: string }) {
            const ok = m.op === "warm" ? true : { run: { ok: true, result: { columns: [], rows: [] }, command: "SELECT", rowCount: 0, ms: 1 }, feedback: { ok: true } };
            const reply = () => w.onmessage?.({ data: { id: m.id, ok: true, data: ok } } as MessageEvent);
            if (m.op === "warm") w.warm = reply;
            else queueMicrotask(reply);
          },
          terminate() { w.terminated = true; },
        };
        workers.push(w);
        return w as WorkerLike;
      });
    render(<ReviewSession cards={[taskCard()]} store={store} now={() => now} onExit={() => {}} makeSqlClient={make} />);
    await waitFor(() => expect(workers).toHaveLength(1));
    fireEvent.change(screen.getByRole("textbox", { name: "SQL query" }), { target: { value: t1.solution } });
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    fireEvent.click(screen.getByRole("button", { name: "End session" }));
    expect(await screen.findByText("No cards answered.")).toBeTruthy();
    workers[0]!.warm?.();
    await new Promise((r) => setTimeout(r, 20));
    expect(workers.every((w) => w.terminated)).toBe(true);
    expect(await store.allAttempts()).toEqual([]);
    expect(screen.getByText("No cards answered.")).toBeTruthy();
  });

  it("lets a learner skip a task card the database can't run, without marking it", async () => {
    const store = openStore(new IDBFactory());
    const client = { ready: vi.fn(async () => false), check: vi.fn(), setSetup: vi.fn(), setTransactions: vi.fn(), dispose: vi.fn() };
    render(<ReviewSession cards={[taskCard()]} store={store} now={() => now} onExit={() => {}} makeSqlClient={() => client as unknown as SqlClient} />);
    expect(await screen.findByText("The practice database couldn't start. Try again, and if it still won't, reload the page.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Skip this card" }));
    expect(await screen.findByText("No cards answered.")).toBeTruthy();
    expect(screen.getByText("1 card wasn't answered: it stays due.")).toBeTruthy();
    expect(await store.allAttempts()).toEqual([]);
  });
});

describe("a review session with an API task card", () => {
  const first = apiLessons.find((l) => l.slug === "what-is-an-api")!;
  const t1 = first.tasks[0]!;

  it("sends an API task card in the page and records its mark", async () => {
    const store = openStore(new IDBFactory());
    render(<ReviewSession cards={[toSessionCard(`task:${first.id}/${t1.id}`)!]} store={store} now={() => now} onExit={() => {}} />);
    fireEvent.change(screen.getByRole("textbox", { name: "HTTP request" }), { target: { value: t1.solution } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(document.querySelector(".px-verdict b")?.textContent).toBe("Solved."));
    expect(screen.getByRole("link", { name: "Go to the lesson task" }).getAttribute("href")).toBe(`/apis/what-is-an-api?task=${t1.id}`);
    await waitFor(async () => expect((await store.allAttempts()).map((a) => [a.questionId, a.correct])).toEqual([[`task:${first.id}/${t1.id}`, true]]));
  });
});

describe("a review session with a Linux task card", () => {
  it("runs a Linux task card, records its mark, and starts no database", async () => {
    const store = openStore(new IDBFactory());
    const make = vi.fn();
    render(<ReviewSession cards={[toSessionCard("task:linux-file-system/go-to-tmp")!]} store={store} now={() => now} onExit={() => {}} makeSqlClient={make} />);
    const input = screen.getByRole("textbox", { name: "Command" });
    fireEvent.change(input, { target: { value: "cd /tmp && pwd" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(document.querySelector(".px-verdict b")?.textContent).toBe("Solved."));
    expect(screen.getByRole("link", { name: "Go to the lesson task" }).getAttribute("href")).toBe("/linux/file-system?task=go-to-tmp");
    await waitFor(async () => expect((await store.allAttempts()).map((a) => [a.questionId, a.correct])).toEqual([["task:linux-file-system/go-to-tmp", true]]));
    expect(make).not.toHaveBeenCalled();
  });
});

describe("a review session with a DSA prediction card", () => {
  it("draws the card once its code has loaded, and records the answer", async () => {
    const store = openStore(new IDBFactory());
    render(<ReviewSession cards={[toSessionCard("learn:dsa-two-pointers/inward")!]} store={store} now={() => now} onExit={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "hi, left to 8" }, { timeout: 10000 }));
    expect(await screen.findByText("Right: hi, left to 8.")).toBeTruthy();
    await waitFor(async () => expect((await store.allAttempts()).map((a) => [a.questionId, a.correct])).toEqual([["learn:dsa-two-pointers/inward", true]]));
  });
});

describe("a review session with a Find the bug card", () => {
  it("loads the bug card, and keeps the tapped line as the attempt", async () => {
    const store = openStore(new IDBFactory());
    render(<ReviewSession cards={[toSessionCard("q:bug-two-pointers")!]} store={store} now={() => now} onExit={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Line 4: while (lo <= hi) {" }, { timeout: 10000 }));
    await waitFor(async () => expect((await store.allAttempts()).map((a) => [a.questionId, a.answer, a.correct])).toEqual([["q:bug-two-pointers", "ts:4", true]]));
    expect(await screen.findByText("Right: line 4.")).toBeTruthy();
  });

  it("names the run's steps apart from the session's Next", async () => {
    render(<ReviewSession cards={[toSessionCard("q:bug-two-pointers")!, toSessionCard("q:latency-which-number")!]} store={openStore(new IDBFactory())} now={() => now} onExit={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Line 2: let lo = 0;" }, { timeout: 10000 }));
    expect(screen.getAllByRole("button", { name: "Next" })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Next move" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back a move" })).toBeTruthy();
  });
});

describe("a review session with a guided solve", () => {
  it("loads the guided card, and keeps its seven answers and its mark as the attempt", async () => {
    const store = openStore(new IDBFactory());
    render(<ReviewSession cards={[toSessionCard("q:guided-two-pointers")!]} store={store} now={() => now} onExit={() => {}} />);
    await screen.findByText("Step 1 of 7: Restate", undefined, { timeout: 10000 });
    answerRight(dsaGuidedCard("guided-two-pointers")!);
    await waitFor(async () => expect((await store.allAttempts()).map((a) => [a.questionId, (a.answer as string[]).length, a.correct])).toEqual([["q:guided-two-pointers", 7, true]]));
  });
});
