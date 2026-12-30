// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { IDBFactory } from "fake-indexeddb";
import { render, screen } from "@testing-library/react";
import { openStore } from "@tintelix/store";
import { practiceIndex } from "./data";
import { DueCard } from "./DueCard";

const now = new Date(2026, 11, 27, 10);
const index = practiceIndex();

/** Every package a module reaches through its value imports, following relative imports within the app. */
function packagesReached(entry: string): Set<string> {
  const found = new Set<string>();
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const src = readFileSync(file, "utf8");
    for (const m of src.matchAll(/^import\s+(?!type\b)[^;]*?from\s+"([^"]+)"|^import\s+"([^"]+)"|import\("([^"]+)"\)/gm)) {
      const spec = (m[1] ?? m[2] ?? m[3])!;
      if (!spec.startsWith(".")) found.add(spec);
      else {
        const base = resolve(dirname(file), spec);
        const next = [".tsx", ".ts", "/index.ts"].map((ext) => base + ext).find(existsSync);
        if (next) visit(next);
      }
    }
  };
  visit(entry);
  return found;
}

describe("Home's Due today card", () => {
  it("stays hidden when nothing is due, or storage is blocked", async () => {
    const { container } = render(<DueCard index={index} store={openStore(new IDBFactory())} now={now} />);
    const blocked = render(<DueCard index={index} store={openStore(null)} now={now} />);
    await new Promise((r) => setTimeout(r, 50));
    expect(container.textContent).toBe("");
    expect(blocked.container.textContent).toBe("");
  });

  it("counts the cards to review and links to Practice", async () => {
    const store = openStore(new IDBFactory());
    await store.saveStep("latency-percentiles", 5, 6);
    render(<DueCard index={index} store={store} now={now} />);
    expect(await screen.findByText("3 cards to review")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Review now/ }).getAttribute("href")).toBe("/practice");
  });

  it("loads no lesson content, scheduler or schema on Home: the page hands it a small index", () => {
    const reached = packagesReached(resolve(__dirname, "DueCard.tsx"));
    expect([...reached].filter((p) => /^@tintelix\/(content|schema)$|^@tintelix\/practice$|^ts-fsrs|^zod/.test(p))).toEqual([]);
    expect(index.fresh.find((f) => f.card === "q:latency-which-number")).toEqual({ card: "q:latency-which-number", lesson: "latency-percentiles", at: 2 });
    expect(index.learn).toContain("learn:sql-null/not-mumbai");
    expect(index.fresh.map((f) => f.card)).toContain("q:estimation-average-rate");
  });
});
