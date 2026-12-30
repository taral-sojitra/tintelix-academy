// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { practiceQuestions } from "@tintelix/content";
import { toSessionCard } from "./data";
import { answerLabel, optionOrder, QuestionCard } from "./QuestionCard";

describe("a question card", () => {
  it("doesn't give the answer away by position: options show shuffled, the same way all day for one question", () => {
    const optioned = practiceQuestions.filter((q) => q.type === "choice" || q.type === "tradeoff" || q.type === "pattern");
    const firstIsRight: string[] = [];
    const positions = [0, 0, 0, 0, 0];
    for (const q of optioned) {
      const shownQ = toSessionCard(`q:${q.id}`)!.content;
      const right = shownQ.kind === "question" && (shownQ.question.type === "choice" || shownQ.question.type === "pattern") ? shownQ.question.options[shownQ.question.answer]! : q.type === "tradeoff" ? q.options[q.answer]!.text : "";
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
    // It renders every choice and tradeoff question twice: over 700 of them since DSA's came in.
  }, 30_000);

  it("changes the order from day to day, so a position can't be learned, but not under a card on screen", () => {
    const optioned = practiceQuestions.filter((q) => q.type === "choice" || q.type === "tradeoff");
    const days = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"];
    const texts = (q: (typeof optioned)[number]) => (q.type === "choice" ? q.options : q.type === "tradeoff" ? q.options.map((o) => o.text) : []);
    const varied = optioned.filter((q) => new Set(days.map((day) => optionOrder(texts(q).length, `${q.id}:${day}`).join())).size >= 2);
    expect(varied.length).toBeGreaterThanOrEqual(0.8 * optioned.length);
    // The card shows that order. Rendering every question on every day is slow, so one in ten.
    for (const q of optioned.filter((_, i) => i % 10 === 0)) {
      for (const day of days) {
        render(<QuestionCard card={toSessionCard(`q:${q.id}`)!} day={day} result={null} onAnswer={() => {}} />);
        const expected = optionOrder(texts(q).length, `${q.id}:${day}`).map((i) => texts(q)[i]);
        expect(screen.getAllByRole("button").map((b) => b.textContent), `${q.id} on ${day}`).toEqual(expected);
        cleanup();
      }
    }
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
    expect(["Tbps", "PB", "GB a second", "Mbit/s"].map(answerLabel)).toEqual(["Your answer (terabits per second)", "Your answer (petabytes)", "Your answer (gigabytes a second)", "Your answer (megabits a second)"]);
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

  describe("a Spot the pattern card", () => {
    it("shows DSA · Spot the pattern, never its topic, until it's answered", () => {
      const { container } = render(<QuestionCard card={toSessionCard("q:spot-01")!} day="2026-12-27" result={null} onAnswer={() => {}} />);
      expect(container.querySelector(".eyebrow")?.textContent).toBe("DSA · Spot the pattern");
      expect(screen.getAllByRole("button").map((b) => b.textContent).sort()).toEqual(["Binary search", "Hashing", "Sliding window", "Two pointers"]);
      // The answer's topic shows only as one of the four options.
      for (const b of container.querySelectorAll("button")) b.remove();
      expect(container.textContent).not.toContain("Hashing");
    });

    it("names the right topic and the signal once answered", () => {
      render(<QuestionCard card={toSessionCard("q:spot-01")!} day="2026-12-27" result={{ correct: false, answer: 1 }} onAnswer={() => {}} />);
      expect(screen.getByText("Not quite: it's Hashing.")).toBeTruthy();
      expect(screen.getByText(/The signal:/).closest("p")?.textContent).toContain("remember each price and where it was");
    });
  });
});
