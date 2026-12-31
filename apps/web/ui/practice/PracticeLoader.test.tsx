// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { PracticeLoader } from "./PracticeLoader";

describe("PracticeLoader", () => {
  it("shows the Practice heading while the view loads, then the view", async () => {
    render(<PracticeLoader />);
    expect(screen.getByRole("heading", { level: 1, name: "Practice" })).toBeTruthy();
    expect(await screen.findByText("No cards yet", {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("imports no course content itself", () => {
    const src = readFileSync(join(import.meta.dirname, "PracticeLoader.tsx"), "utf8");
    expect(src).not.toContain("@tintelix/content");
    expect(src).not.toMatch(/from\s+"\.\/PracticeView"/);
    expect(src).toContain('import("./PracticeView")');
  });
});
