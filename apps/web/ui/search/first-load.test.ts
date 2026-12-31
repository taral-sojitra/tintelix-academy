import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Static imports only: `import("./x")` loads on first open, so it doesn't count.
function staticImports(file: string): string[] {
  const src = readFileSync(file, "utf8");
  return [...src.matchAll(/^(?:import|export)\s[^;]*?from\s+"(\.{1,2}\/[^"]+)"/gm)].map((m) => m[1]!);
}

function reach(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const rel of staticImports(file)) {
    const base = resolve(dirname(file), rel);
    const next = [base, `${base}.ts`, `${base}.tsx`].find((p) => existsSync(p) && !p.endsWith(".css") && /\.tsx?$/.test(p));
    if (next) reach(next, seen);
  }
  return seen;
}

describe("the top bar's Search button", () => {
  it("brings no search code into a page's first load beyond the button and its shortcut", () => {
    const loaded = [...reach(resolve(__dirname, "SearchButton.tsx"))].map((p) => relative(__dirname, p));
    expect(loaded).not.toContain("match.ts");
    expect(loaded).not.toContain("SearchDialog.tsx");
  });
});
