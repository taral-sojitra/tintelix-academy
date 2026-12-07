// @vitest-environment jsdom
import { render } from "@testing-library/react";
import type { DsaPredict } from "@tintelix/schema";
import { PredictCard } from "./PredictCard";

describe("PredictCard", () => {
  it("never lets a line break inside a number range like 8–10", () => {
    const predict = { ask: "How many steps does a list of 8–10 numbers take?", options: ["About 8–10", "About 100"], answer: 0 } as unknown as DsaPredict;
    const { container } = render(<PredictCard predict={predict} chosen={undefined} open onPick={() => {}} />);
    const joined = "8⁠–⁠10";
    expect(container.querySelector(".q")!.textContent).toContain(joined);
    expect(container.querySelector(".opts button")!.textContent).toContain(joined);
    expect(container.querySelector(".opts button")!.getAttribute("aria-label")).toBe("About 8–10");
  });
});

describe("PredictCard focus", () => {
  it("moves focus to the verdict once the learner picks, since the picked button turns itself off", () => {
    const predict = { ask: "Which bucket?", options: ["Bucket 1", "Bucket 2"], answer: 0 } as unknown as DsaPredict;
    let chosen: number | undefined;
    const { container, rerender } = render(<PredictCard predict={predict} chosen={chosen} open onPick={(i) => (chosen = i)} />);
    const first = container.querySelector<HTMLButtonElement>(".opts button")!;
    first.focus();
    first.click();
    rerender(<PredictCard predict={predict} chosen={chosen} open onPick={() => {}} />);
    expect(document.activeElement).toBe(container.querySelector(".verdict"));
  });

  it("doesn't take focus when it opens on a step answered earlier", () => {
    const predict = { ask: "Which bucket?", options: ["Bucket 1", "Bucket 2"], answer: 0 } as unknown as DsaPredict;
    render(<PredictCard predict={predict} chosen={1} open={false} onPick={() => {}} />);
    expect(document.activeElement).toBe(document.body);
  });
});
