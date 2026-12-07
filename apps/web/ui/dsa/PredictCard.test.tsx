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
