// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { practiceQuestions } from "@tintelix/content";
import { toSessionCard } from "./data";
import { QuestionCard } from "./QuestionCard";

describe("a question card", () => {
  it("doesn't give the answer away by position: options show in a fixed shuffled order per question", () => {
    const optioned = practiceQuestions.filter((q) => q.type === "choice" || q.type === "tradeoff");
    const firstIsRight: string[] = [];
    const positions = [0, 0, 0, 0, 0];
    for (const q of optioned) {
      const right = q.type === "choice" ? q.options[q.answer]! : q.type === "tradeoff" ? q.options[q.answer]!.text : "";
      render(<QuestionCard card={toSessionCard(`q:${q.id}`)!} result={null} onAnswer={() => {}} />);
      const shown = screen.getAllByRole("button").map((b) => b.textContent);
      // The same question always shows the same order.
      cleanup();
      render(<QuestionCard card={toSessionCard(`q:${q.id}`)!} result={null} onAnswer={() => {}} />);
      expect(screen.getAllByRole("button").map((b) => b.textContent), q.id).toEqual(shown);
      cleanup();
      positions[shown.indexOf(right)]!++;
      if (shown[0] === right) firstIsRight.push(q.id);
    }
    // No position holds the right answer for more than half the questions.
    for (const n of positions) expect(n).toBeLessThanOrEqual(optioned.length / 2);
    expect(firstIsRight.length).toBeLessThan(optioned.length / 2);
  });
});
