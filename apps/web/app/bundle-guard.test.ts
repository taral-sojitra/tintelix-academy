import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

/**
 * Browser code must not import the whole course (`@tintelix/content`): it is every lesson in one download, and a page
 * that imports it ships all of them (and every page that links there downloads them in the background). A lesson comes
 * through `@tintelix/content/lessons`, small shared data through `@tintelix/content/light`.
 *
 * The walk starts at the route files, follows static imports, and treats a "use client" file and everything it imports
 * as browser code. Dynamic `import()` is a separate download fetched when used, so it isn't followed: that is how
 * Practice, which needs the whole bank, loads it only on its own page.
 */
const web = resolve(import.meta.dirname, "..");
const ENTRY = /^(page|layout|template|not-found|loading|error|global-error|default)\.tsx?$/;
const IMPORT = /(?:^|\n)\s*(import|export)\s+(type\s+)?(?:[^;'"]*?\sfrom\s+)?["']([^"']+)["']/g;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (name === "node_modules" || name.startsWith(".")) return [];
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

function resolveLocal(from: string, spec: string): string | null {
  const base = resolve(dirname(from), spec);
  for (const p of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) if (existsSync(p) && statSync(p).isFile()) return p;
  return null;
}

/** The value imports of a file: [specifier, resolved local path or null]. Type-only imports are left out. */
function valueImports(file: string): [string, string | null][] {
  const src = readFileSync(file, "utf8");
  return [...src.matchAll(IMPORT)].filter((m) => !m[2] && !/^\s*(import|export)\s*\{\s*type\s[^}]*\}/.test(m[0]) && !/^\s*import\s+type\b/.test(m[0].trim())).map((m) => [m[3]!, m[3]!.startsWith(".") ? resolveLocal(file, m[3]!) : null]);
}

const isClient = (file: string) => /^\s*["']use client["']/.test(readFileSync(file, "utf8"));

function walk(): { browser: Set<string>; offenders: Map<string, string[]> } {
  const browser = new Set<string>();
  const server = new Set<string>();
  const offenders = new Map<string, string[]>();
  const visit = (file: string, client: boolean, chain: string[]) => {
    const inBrowser = client || isClient(file);
    const seen = inBrowser ? browser : server;
    if (seen.has(file)) return;
    seen.add(file);
    for (const [spec, local] of valueImports(file)) {
      if (inBrowser && spec === "@tintelix/content" && !offenders.has(file)) offenders.set(file, [...chain, file].map((f) => relative(web, f)));
      if (local) visit(local, inBrowser, [...chain, file]);
    }
  };
  for (const f of files(join(web, "app")).filter((f) => ENTRY.test(f.split("/").pop()!))) visit(f, false, []);
  return { browser, offenders };
}

describe("browser code and the whole course", () => {
  it("no browser-side file reaches the whole course", () => {
    const { browser, offenders } = walk();
    expect(browser.size, "the walk should see the site's browser code").toBeGreaterThanOrEqual(40);
    expect([...offenders.values()].map((chain) => chain.join(" → "))).toEqual([]);
  });

  it("sees a type-only import as no import", () => {
    // LessonHost needs only the lesson types from the loader table's entry; the walk must not count that as code.
    const host = join(web, "ui/lesson/LessonHost.tsx");
    expect(valueImports(host).map(([s]) => s)).not.toContain("@tintelix/schema");
    expect(walk().browser.has(host)).toBe(true);
  });
});
