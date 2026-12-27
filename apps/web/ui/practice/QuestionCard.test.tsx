// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { practiceQuestions } from "@tintelix/content";
import { toSessionCard } from "./data";
import { answerLabel, QuestionCard } from "./QuestionCard";

describe("a question card", () => {
  it("doesn't give the answer away by position: options show shuffled, the same way all day for one question", () => {
    const optioned = practiceQuestions.filter((q) => q.type === "choice" || q.type === "tradeoff");
    const firstIsRight: string[] = [];
    const positions = [0, 0, 0, 0, 0];
    for (const q of optioned) {
      const right = q.type === "choice" ? q.options[q.answer]! : q.type === "tradeoff" ? q.options[q.answer]!.text : "";
      render(<QuestionCard card={toSessionCard(`q:${q.id}`)!} day="2026-12-27" result={null} onAnswer={() => {}} />);
      const shown = screen.getAllByRole("button").map((b) => b.textContent);
      // On one day, the same question always shows the same order.
      cleanup();
      render(<QuestionCard card={toSessionCard(`q:${q.id}`)!} day="2026-12-27" result={null} onAnswer={() => {}} />);
      expect(screen.getAllByRole("button").map((b) => b.textContent), q.id).toEqual(shown);
      cleanup();
      positions[shown.indexOf(right)]!++;
      if (shown[0] === right) firstIsRight.push(q.id);
    }
    // No position holds the right answer for more than half the questions.
    for (const n of positions) expect(n).toBeLessThanOrEqual(optioned.length / 2);
    expect(firstIsRight.length).toBeLessThan(optioned.length / 2);
  });

  it("changes the order from day to day, so a position can't be learned, but not under a card on screen", () => {
    const optioned = practiceQuestions.filter((q) => q.type === "choice" || q.type === "tradeoff");
    const days = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"];
    let varied = 0;
    for (const q of optioned) {
      const orders = new Set<string>();
      for (const day of days) {
        render(<QuestionCard card={toSessionCard(`q:${q.id}`)!} day={day} result={null} onAnswer={() => {}} />);
        orders.add(screen.getAllByRole("button").map((b) => b.textContent).join("|"));
        cleanup();
      }
      if (orders.size >= 2) varied++;
    }
    expect(varied).toBeGreaterThanOrEqual(0.8 * optioned.length);
    const card = toSessionCard("q:scaling-shared-parts")!;
    const { rerender } = render(<QuestionCard card={card} day="2026-12-01" result={null} onAnswer={() => {}} />);
    const before = screen.getAllByRole("button").map((b) => b.textContent);
    for (const day of days) rerender(<QuestionCard card={card} day={day} result={null} onAnswer={() => {}} />);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(before);
  });

  it("speaks every unit in the bank in words, never as letters", () => {
    const units = [...new Set(practiceQuestions.flatMap((q) => (q.type === "number" && q.unit ? [q.unit] : [])))];
    const spelled = units.map(answerLabel).filter((l) => /\b(?:[A-Z]{2,}|[A-Z][a-z]?ps|ms|s)\b/.test(l.replace("Your answer", "")));
    expect(spelled).toEqual([]);
    expect(["Tbps", "PB", "GB a second"].map(answerLabel)).toEqual(["Your answer (terabits per second)", "Your answer (petabytes)", "Your answer (gigabytes a second)"]);
  });

  it("labels the number box so it reads naturally aloud", () => {
    expect(["%", "ms", "s", "GB", "a second", "requests", "orders a second", undefined].map(answerLabel)).toEqual([
      "Your answer (percent)",
      "Your answer (milliseconds)",
      "Your answer (seconds)",
      "Your answer (gigabytes)",
      "Your answer (per second)",
      "Your answer (requests)",
      "Your answer (orders a second)",
      "Your answer",
    ]);
  });
});
