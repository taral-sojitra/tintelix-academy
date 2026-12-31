// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { DsaStep } from "@tintelix/schema";
import { DsaTrack } from "./DsaNarrative";

afterEach(cleanup);

const steps = [
  { id: "slow", part: "slow", title: "The slow way checks every pair", short: "Slow way" },
  { id: "pattern", part: "pattern", title: "Remember what you've seen", short: "Map" },
] as unknown as DsaStep[];

describe("the DSA step track", () => {
  it("names each step by what it shows, with the full title as its description", () => {
    render(<DsaTrack steps={steps} current={0} onGo={() => {}} />);
    const map = screen.getByRole("button", { name: "Step 2: Map" });
    expect(map.textContent).toContain("Map");
    expect(map.getAttribute("title")).toBe("Remember what you've seen");
  });
});
