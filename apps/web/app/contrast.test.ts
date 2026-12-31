import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(__dirname, "../../..");
const DIRS = ["apps/web/app", "apps/web/ui", "packages/stage/src"];

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? cssFiles(p) : p.endsWith(".css") ? [p] : [];
  });
}

describe("theme colours in the CSS", () => {
  it("no rule puts white text on a light fill", () => {
    const bad: string[] = [];
    for (const file of DIRS.flatMap((d) => cssFiles(join(ROOT, d)))) {
      const css = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const body = m[2]!;
        const white = /(^|;|\s)color:\s*(#fff\b|#ffffff\b|white\b)/i.test(body);
        const light = /background(-color)?:\s*var\(--(primary|green|amber|red)\)/.test(body);
        if (white && light) bad.push(`${relative(ROOT, file)}: ${m[1]!.trim()}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
