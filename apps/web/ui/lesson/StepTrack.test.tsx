// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { Step } from "@tintelix/schema";
import { StepTrack } from "./StepTrack";

afterEach(cleanup);

const steps = [
  { id: "drowning", tag: "problem", title: "The database is drowning", short: "Drowning", text: ["x"], live: "LIVE" },
  { id: "fix", tag: "solution", title: "Add a cache", short: "Fix", text: ["y"], live: "LIVE" },
] as unknown as Step[];

describe("the step track", () => {
  it("names each step by what it shows, with the full title as its description", () => {
    render(<StepTrack steps={steps} current={0} onGo={() => {}} />);
    const fix = screen.getByRole("button", { name: "Step 2: Fix" });
    expect(fix.textContent).toContain("Fix");
    expect(fix.getAttribute("title")).toBe("Add a cache");
    expect(screen.getByRole("button", { name: "Step 1: Drowning" }).getAttribute("title")).toBe("The database is drowning");
  });
});
