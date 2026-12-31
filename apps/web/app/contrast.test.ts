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

/** Selector → its last value per property, across the whole file (comma lists split). */
function parse(css: string): Map<string, Map<string, string>> {
  const out = new Map<string, Map<string, string>>();
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const props = [...m[2]!.matchAll(/([a-z-]+)\s*:\s*([^;]+)/g)].map((x) => [x[1]!, x[2]!.trim()] as const);
    for (const sel of m[1]!.split(",").map((x) => x.trim()).filter(Boolean)) {
      const map = out.get(sel) ?? new Map<string, string>();
      for (const [k, v] of props) map.set(k, v);
      out.set(sel, map);
    }
  }
  return out;
}

/** White icons on a coloured tile, with a text label beside them: graphics (3:1), not text. */
const ICON_ONLY = [".tx-tile", ".comp-icon"];

describe("theme colours in the CSS", () => {
  it("no rule puts white text on a light fill, even when colour and fill are set in different rules", () => {
    const bad: string[] = [];
    for (const file of DIRS.flatMap((d) => cssFiles(join(ROOT, d)))) {
      const rules = parse(readFileSync(file, "utf8"));
      for (const [sel, props] of rules) {
        if (!/^var\(--(primary|green|amber|red|cyan|violet|blue)\)/.test(props.get("background") ?? props.get("background-color") ?? "")) continue;
        // The colour may come from a base rule this selector extends (".mark" for ".mark.a").
        const color = props.get("color") ?? [...rules].find(([base]) => sel !== base && sel.startsWith(base) && /^[.:[]/.test(sel.slice(base.length)) && rules.get(base)!.has("color"))?.[1].get("color");
        if (color && /^(#fff\b|#ffffff\b|white\b)/i.test(color) && !ICON_ONLY.some((i) => sel.startsWith(i))) bad.push(`${relative(ROOT, file)}: ${sel}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("hides a hidden diagram node from screen readers too, not only from the eye", () => {
    const rules = parse(readFileSync(join(ROOT, "packages/stage/src/stage.css"), "utf8"));
    expect(rules.get(".tx-node.hidden")?.get("visibility")).toBe("hidden");
  });

  it("no rule puts white text on a light fill (same rule)", () => {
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
