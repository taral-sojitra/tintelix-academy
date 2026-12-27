// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { lessons } from "@tintelix/content";
import type { BoardWidget, Lesson, Outputs } from "@tintelix/schema";
import { fillOutputs } from "@tintelix/schema/format";
import { paintWidget, widgetHtml } from "@tintelix/stage";

/** A widget's visible text, painted from these outputs. */
function widgetText(w: BoardWidget, d: Outputs): string {
  const host = document.createElement("div");
  host.innerHTML = widgetHtml(w, "k");
  const root = host.querySelector<HTMLElement>('[data-w="k"]') ?? (host.firstElementChild as HTMLElement);
  paintWidget(root, w, d, 0);
  for (const el of [...host.querySelectorAll("[hidden]")]) el.remove();
  return host.textContent ?? "";
}

/** Every combination of {min, the step's value, max} over the step's own sliders (entering a step resets the rest). */
function combos(l: Lesson, controls: string[], start: Record<string, number>): Record<string, number>[] {
  return controls.reduce<Record<string, number>[]>(
    (acc, c) => acc.flatMap((a) => [...new Set([l.controls[c]!.min, start[c] ?? l.controls[c]!.min, l.controls[c]!.max])].map((v) => ({ ...a, [c]: v }))),
    [{}],
  );
}

/**
 * "1" before a plural noun, not part of a decimal: "1 calls", or "1 extra indexes" after a small set of describing
 * words. Verbs and singular nouns that end in s ("Replica 1 takes over", "1 address") and magnitudes ("1 million
 * followers") are fine.
 */
const ONE = /(?<![\d.,]|\+ )\b1 ([a-z]+)(?: ([a-z]+))?/g;
const ENDS_IN_S_OK = new Set(["is", "was", "has", "does", "gets", "takes", "signs", "ms", "address", "access", "status", "plus", "as", "thus", "less"]);
const DESCRIBING = new Set(["extra", "other", "more", "needless", "parity", "new", "old", "open", "failed", "spare", "idle", "busy", "healthy", "dead", "live", "missing", "wasted", "duplicate", "lost", "stale", "free", "full", "empty", "active", "unused", "slow", "fast", "hot", "cold", "virtual", "read", "public", "private", "different", "separate"]);
const plural = (w: string | undefined) => !!w && w.length > 1 && w.endsWith("s") && !w.endsWith("ss") && !w.endsWith("us") && !ENDS_IN_S_OK.has(w);
const BROKEN = /NaN|undefined|Infinity|\{[A-Za-z][A-Za-z0-9]*(?::[^{}]*)?\}/;

/** Every position of one slider, at its step (at most 400, evenly spaced). */
function positions(min: number, max: number, step = 1): number[] {
  const n = Math.round((max - min) / step) + 1;
  const stride = Math.max(1, Math.ceil(n / 400));
  const out: number[] = [];
  for (let k = 0; k < n; k += stride) out.push(Math.round((min + k * step) * 1e6) / 1e6);
  if (out.at(-1) !== max) out.push(max);
  return out;
}

/** What's wrong with this on-screen text, if anything. */
function problemsIn(text: string): string[] {
  const found: string[] = [];
  for (const m of text.matchAll(ONE)) if (plural(m[1]) || (DESCRIBING.has(m[1]!) && plural(m[2]))) found.push(text.slice(Math.max(0, m.index - 50), m.index + 40));
  const b = BROKEN.exec(text);
  if (b) found.push(text.slice(Math.max(0, b.index - 50), b.index + 40));
  return found;
}

describe("every slider lesson (System Design, Networks, Microservices) across its sliders", () => {
  it("shows no '1 <plural>', NaN, undefined, Infinity or unfilled {output}: text, tiles, floats, widgets and cheatsheets", () => {
    let checked = 0;
    const problems = new Set<string>();
    for (const l of lessons) {
      const board = l.scene.board;
      const widgets = Object.values(board?.widgets ?? {}).flat();
      const sheet = l.model.run({ ...l.model.defaults, ...l.cheatsheetInputs });
      for (const p of problemsIn(fillOutputs(l.cheatsheet.flatMap((c) => c.text).join(" | "), sheet).replaceAll("**", ""))) problems.add(`${l.id}/cheatsheet: …${p}…`);
      for (const s of l.steps) {
        const start = { ...l.model.defaults, ...s.model } as Record<string, number>;
        const controls = s.controls ?? [];
        const sweeps = controls.flatMap((c) => positions(l.controls[c]!.min, l.controls[c]!.max, l.controls[c]!.step).map((v) => ({ [c]: v })));
        for (const combo of [...combos(l, controls, start), ...sweeps]) {
          const d = l.model.run({ ...start, ...combo });
          const mode = board?.modes[Math.min(board.modes.length - 1, Math.max(0, Math.round(d.mode ?? 0)))];
          const floats = (mode?.flows ?? []).flatMap(({ flow }) => {
            const f = board!.flows[String(flow)]!;
            return [f.float, ...(f.floats ?? [])].flatMap((x) => (x ? [x.text] : []));
          });
          const templates = [
            ...s.text,
            s.note?.text ?? "",
            ...controls.map((c) => l.controls[c]!.readout ?? ""),
            ...(mode?.tiles ?? []).flatMap((t) => [t.value, t.note]),
            ...(s.changed ?? []).map((x) => x.value ?? ""),
            ...Object.values(board?.subs ?? {}),
            ...floats,
          ];
          const text = [fillOutputs(templates.join(" | "), d).replaceAll("**", ""), ...widgets.map((w) => widgetText(w, d))].join(" | ");
          for (const p of problemsIn(text)) problems.add(`${l.id}/${s.id} at ${JSON.stringify(combo)}: …${p}…`);
          checked++;
        }
      }
    }
    expect([...problems]).toEqual([]);
    expect(checked).toBeGreaterThan(5000);
  });
});

