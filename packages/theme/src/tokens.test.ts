import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DEFAULT_THEME, THEMES } from "./index";

describe("theme tokens", () => {
  it("both themes define the same variables", () => {
    expect(Object.keys(THEMES.blueprint).sort()).toEqual(Object.keys(THEMES.warm).sort());
  });

  it("defaults to the warm theme", () => {
    expect(DEFAULT_THEME).toBe("warm");
  });

  it("theme.css sets every token for both themes", () => {
    const css = readFileSync(fileURLToPath(new URL("./theme.css", import.meta.url)), "utf8");
    const [warmBlock = "", blueprintBlock = ""] = css.split('[data-theme="blueprint"]');
    for (const [name, value] of Object.entries(THEMES.warm)) expect(warmBlock).toContain(`${name}: ${value};`);
    for (const [name, value] of Object.entries(THEMES.blueprint)) expect(blueprintBlock).toContain(`${name}: ${value};`);
  });
});

/** WCAG 2.1 relative luminance and contrast ratio. */
function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe("contrast", () => {
  it("every text colour reaches 4.5:1 on the backgrounds it sits on", () => {
    const failures: string[] = [];
    for (const [theme, t] of Object.entries(THEMES)) {
      const v = (name: string) => (name.startsWith("#") ? name : t[name]);
      const check = (fg: string, bg: string) => {
        const a = v(fg);
        const b = v(bg);
        if (!a || !b) return failures.push(`${theme}: ${fg} on ${bg} — missing`);
        const r = contrast(a, b);
        if (r < 4.5) failures.push(`${theme}: ${fg} (${a}) on ${bg} (${b}) is ${r.toFixed(2)}:1`);
      };
      for (const fg of ["--ink", "--ink-2", "--muted", "--faint", "--primary-ink", "--green-ink", "--amber-ink", "--red-ink", "--violet-ink"])
        for (const bg of ["--bg", "--surface", "--surface-2", "--primary-soft"]) check(fg, bg);
      for (const c of ["green", "amber", "red", "violet"]) check(`--${c}-ink`, `--${c}-soft`);
      for (const bg of ["--primary-fill", "--primary-ink", "--green-ink", "--amber-ink", "--red-ink"]) check("#ffffff", bg);
      for (const fg of ["--label", "--node-sub", "--node-ink", "--node-good", "--node-warn", "--node-bad"]) check(fg, "--node-bg");
      // The diagram has backgrounds of its own: dark in Blueprint, so only these colours go on it.
      const fills = ["--node-active", "--node-visited", "--node-queued", "--node-done", "--node-bad-soft"];
      for (const bg of ["--stage", "--stage-2", "--node-bg", ...fills]) check("--label", bg);
      for (const bg of ["--node-bg", ...fills]) check("--node-ink", bg);
      for (const fg of ["--node-good", "--node-warn", "--node-bad"]) for (const bg of ["--node-bg", "--stage"]) check(fg, bg);
      check("--node-good", "--node-done");
      check("--node-bad", "--node-bad-soft");
      for (const bg of ["--stage", "--node-bg", "--node-active"]) check("--node-accent", bg);
      for (const bg of ["--stage", "--node-bg"]) check("--node-accent-2", bg);
    }
    expect(failures).toEqual([]);
  });
});
