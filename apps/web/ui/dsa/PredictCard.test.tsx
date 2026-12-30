// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { dsaLessons } from "@tintelix/content";
import { vi } from "vitest";
import type { DsaPredict } from "@tintelix/schema";
import { PredictCard } from "./PredictCard";

describe("PredictCard", () => {
  it("never lets a line break inside a number range like 8–10", () => {
    const predict = { ask: "How many steps does a list of 8–10 numbers take?", options: ["About 8–10", "About 100"], answer: 0 } as unknown as DsaPredict;
    const { container } = render(<PredictCard predict={predict} seed="dsa-x/y" chosen={undefined} open onPick={() => {}} />);
    const joined = "8⁠–⁠10";
    expect(container.querySelector(".q")!.textContent).toContain(joined);
    const button = container.querySelector('.opts button[aria-label="About 8–10"]')!;
    expect(button.textContent).toContain(joined);
  });

  it("shows its options in an order of its own, so the answer isn't always first, and passes the option's own index", () => {
    // Every DSA prediction lists its answer first.
    const all = dsaLessons.flatMap((l) => l.steps.filter((s) => s.predict).map((s) => ({ seed: `${l.id}/${s.id}`, predict: s.predict! })));
    let first = 0;
    for (const { seed, predict } of all) {
      const { container } = render(<PredictCard predict={predict} seed={seed} chosen={undefined} open onPick={() => {}} />);
      if (container.querySelector(".opts button")?.getAttribute("aria-label") === predict.options[predict.answer]) first++;
      cleanup();
    }
    expect(first).toBeLessThanOrEqual(all.length / 2);
    const predict = { ask: "?", options: ["a", "b", "c"], answer: 0 } as unknown as DsaPredict;
    const onPick = vi.fn();
    render(<PredictCard predict={predict} seed="dsa-x/y" chosen={undefined} open onPick={onPick} />);
    fireEvent.click(screen.getByRole("button", { name: "c" }));
    expect(onPick).toHaveBeenCalledWith(2);
  });
});
