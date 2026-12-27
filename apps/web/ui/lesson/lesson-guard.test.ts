// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { lessons } from "@tintelix/content";
import type { BoardWidget, Lesson, Outputs } from "@tintelix/schema";
import { fillOutputs } from "@tintelix/schema/format";
import { paintWidget, stageText, widgetHtml } from "@tintelix/stage";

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
 * "1" before a plural, not part of a decimal or "N + 1": "1 calls", "1 sub-counters", or a plural after a describing
 * word ("1 extra indexes") or a capitalised one ("1 NAT entries", "1 Redis shards"). Verbs and singulars that end in
 * s ("Replica 1 takes over", "1 address", "1 needless election") and magnitudes ("1 million followers") are fine.
 */
const ONE = /(?<![\d.,]|\+ )\b1 ([A-Za-z][\w-]*)(?: ([A-Za-z][\w-]*))?/g;
const ENDS_IN_S_OK = new Set(["is", "was", "has", "does", "gets", "takes", "signs", "ms", "address", "access", "status", "plus", "as", "thus", "less"]);
const DESCRIBING = new Set(["extra", "other", "more", "needless", "parity", "new", "old", "open", "failed", "spare", "idle", "busy", "healthy", "dead", "live", "missing", "wasted", "duplicate", "lost", "stale", "free", "full", "empty", "active", "unused", "slow", "fast", "hot", "cold", "virtual", "read", "public", "private", "different", "separate"]);
const plural = (w: string | undefined) => !!w && w.length > 1 && /[a-z]s$/.test(w) && !/(ss|us)$/.test(w) && !ENDS_IN_S_OK.has(w);
/** Units read as a measure, not a describing word: "1 KB records" is right. */
const UNITS = new Set(["KB", "MB", "GB", "TB", "PB", "EB", "Kbps", "Mbps", "Gbps", "Tbps", "GHz", "MHz"]);
const describing = (w: string) => DESCRIBING.has(w) || (/^[A-Z]/.test(w) && !UNITS.has(w));
/** A count that is the subject with no noun after it: "the other 1 stay", "one of 1 Redis shards". */
const ONE_OF = /\b(?:the other|each of the|one of|all) 1(?![\d.,\w])/g;
/** A duration printed where a rate or a bare number was meant: "60 s s", "60 s-second", "3 min photos a second". */
const DOUBLE_UNIT = /\b\d[\d.,]* (?:s|min|h)(?:[ -](?:s|secs?|seconds?|minutes?|hours?)\b| [a-z]+ (?:a|per) second\b)/g;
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
  const at = (i: number) => text.slice(Math.max(0, i - 50), i + 40);
  const found: string[] = [];
  for (const m of text.matchAll(ONE)) if ((plural(m[1]) && !/^[A-Z]/.test(m[1]!)) || (describing(m[1]!) && plural(m[2]))) found.push(at(m.index));
  for (const m of text.matchAll(ONE_OF)) found.push(at(m.index));
  for (const m of text.matchAll(DOUBLE_UNIT)) found.push(at(m.index));
  const b = BROKEN.exec(text);
  if (b) found.push(at(b.index));
  return found;
}

/** A few evenly spaced positions of one slider, ends included (for the slower stage check). */
function samples(min: number, max: number, step = 1, n = 12): number[] {
  const all = positions(min, max, step);
  const stride = Math.max(1, Math.ceil(all.length / n));
  return [...new Set([...all.filter((_, i) => i % stride === 0), max])];
}

describe("every slider lesson (System Design, Networks, Microservices) across its sliders", () => {
  it.each(lessons.map((l) => [l.id, l] as const))("%s shows no '1 <plural>', doubled unit, NaN, undefined, Infinity or unfilled {output}", (_, l) => {
    const problems = new Set<string>();
    const board = l.scene.board;
    const widgets = Object.values(board?.widgets ?? {}).flat();
    const sheet = l.model.run({ ...l.model.defaults, ...l.cheatsheetInputs });
    for (const p of problemsIn(fillOutputs(l.cheatsheet.flatMap((c) => c.text).join(" | "), sheet).replaceAll("**", ""))) problems.add(`cheatsheet: …${p}…`);
    l.steps.forEach((s, stepIndex) => {
      const start = { ...l.model.defaults, ...s.model } as Record<string, number>;
      const controls = s.controls ?? [];
      const ends = combos(l, controls, start);
      const sweep = controls.flatMap((c) => positions(l.controls[c]!.min, l.controls[c]!.max, l.controls[c]!.step).map((v) => ({ [c]: v })));
      const sampled = controls.flatMap((c) => samples(l.controls[c]!.min, l.controls[c]!.max, l.controls[c]!.step).map((v) => ({ [c]: v })));
      for (const combo of [...ends, ...sweep]) {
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
        for (const p of problemsIn(text)) problems.add(`${s.id} at ${JSON.stringify(combo)}: …${p}…`);
      }
      for (const combo of [...ends, ...sampled]) {
        for (const p of problemsIn(stageText(l, stepIndex, { ...start, ...combo }))) problems.add(`${s.id} stage at ${JSON.stringify(combo)}: …${p}…`);
      }
    });
    expect([...problems]).toEqual([]);
  }, 60_000);
});

