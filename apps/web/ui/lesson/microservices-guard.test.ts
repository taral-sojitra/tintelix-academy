// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { encodeMessage, grpcFrame, hex } from "@tintelix/api";
import { lessons, RESERVE_FIELDS, RESERVE_JSON } from "@tintelix/content";
import type { BoardWidget, Lesson, Outputs } from "@tintelix/schema";
import { fillOutputs } from "@tintelix/schema/format";
import { paintWidget, widgetHtml } from "@tintelix/stage";

const ms = lessons.filter((l) => l.home === "microservices");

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

/** "1" before a plural noun (one optional word between), not part of a decimal; a few phrases are fine. */
const SINGULAR = /(?<![\d.,])\b1 (?:[a-z]+ )?[a-z]+s\b/g;
const SINGULAR_OK = /^1 (of|is|was|has|does|ms)\b/;
const BROKEN = /NaN|undefined|Infinity|\{[A-Za-z][A-Za-z0-9]*\}/;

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
  for (const m of text.matchAll(SINGULAR)) if (!SINGULAR_OK.test(m[0]) && !text.slice(0, m.index).endsWith("PID ")) found.push(text.slice(Math.max(0, m.index - 50), m.index + 40));
  const b = BROKEN.exec(text);
  if (b) found.push(text.slice(Math.max(0, b.index - 50), b.index + 40));
  return found;
}

describe("every Microservices step across its sliders", () => {
  it("shows no '1 <plural>', NaN, undefined, Infinity or unfilled {output}: text, tiles, floats, widgets and cheatsheets", () => {
    let checked = 0;
    const problems = new Set<string>();
    for (const l of ms) {
      const board = l.scene.board!;
      const widgets = Object.values(board.widgets ?? {}).flat();
      const sheet = l.model.run({ ...l.model.defaults, ...l.cheatsheetInputs });
      for (const p of problemsIn(fillOutputs(l.cheatsheet.flatMap((c) => c.text).join(" | "), sheet).replaceAll("**", ""))) problems.add(`${l.id}/cheatsheet: …${p}…`);
      for (const s of l.steps) {
        const start = { ...l.model.defaults, ...s.model } as Record<string, number>;
        const controls = s.controls ?? [];
        const sweeps = controls.flatMap((c) => positions(l.controls[c]!.min, l.controls[c]!.max, l.controls[c]!.step).map((v) => ({ [c]: v })));
        for (const combo of [...combos(l, controls, start), ...sweeps]) {
          const d = l.model.run({ ...start, ...combo });
          const mode = board.modes[Math.min(board.modes.length - 1, Math.max(0, Math.round(d.mode ?? 0)))]!;
          const floats = mode.flows.flatMap(({ flow }) => {
            const f = board.flows[String(flow)]!;
            return [f.float, ...(f.floats ?? [])].flatMap((x) => (x ? [x.text] : []));
          });
          const templates = [
            ...s.text,
            s.note?.text ?? "",
            ...controls.map((c) => l.controls[c]!.readout ?? ""),
            ...mode.tiles.flatMap((t) => [t.value, t.note]),
            ...(s.changed ?? []).map((x) => x.value ?? ""),
            ...Object.values(board.subs ?? {}),
            ...floats,
          ];
          const text = [fillOutputs(templates.join(" | "), d).replaceAll("**", ""), ...widgets.map((w) => widgetText(w, d))].join(" | ");
          for (const p of problemsIn(text)) problems.add(`${l.id}/${s.id} at ${JSON.stringify(combo)}: …${p}…`);
          checked++;
        }
      }
    }
    expect([...problems]).toEqual([]);
    expect(checked).toBeGreaterThan(1000);
  });
});

describe("lesson 2's contexts widget", () => {
  it("lists the fields the model counts: one shared Product, then one card per context", () => {
    const l = ms.find((x) => x.slug === "service-boundaries")!;
    const w: BoardWidget = { kind: "custom", name: "contexts" };
    const cards = (mode: number) => {
      const d = l.model.run({ ...l.model.defaults, mode });
      const host = document.createElement("div");
      host.innerHTML = widgetHtml(w, "k");
      const root = host.querySelector<HTMLElement>('[data-w="k"]')!;
      paintWidget(root, w, d, 0);
      const shown = [...root.querySelectorAll<HTMLElement>(".tx-ms-ctx-card")].filter((c) => !c.hidden && !c.closest("[hidden]"));
      return { d, fields: shown.map((c) => c.querySelector("p")!.textContent!.split(" · ")) };
    };
    const one = cards(0);
    expect(one.fields).toHaveLength(1);
    expect(one.fields[0]).toHaveLength(one.d.sharedFields!);
    const four = cards(2);
    expect(four.fields).toHaveLength(four.d.contexts!);
    expect(Math.max(...four.fields.map((f) => f.length))).toBe(four.d.contextFields);
    expect(four.fields.flat()).toHaveLength(four.d.sharedFields!);
  });
});

describe("lesson 5's wire widget", () => {
  it("shows the exact request the model measures: its JSON and its gRPC frame", () => {
    const l = ms.find((x) => x.slug === "rest-vs-grpc")!;
    const wire: BoardWidget = { kind: "custom", name: "wire" };
    const rows = (wireStage: number) => {
      const host = document.createElement("div");
      host.innerHTML = widgetHtml(wire, "k");
      const root = host.querySelector<HTMLElement>('[data-w="k"]')!;
      paintWidget(root, wire, l.model.run({ ...l.model.defaults, mode: wireStage }), 0);
      return Object.fromEntries([...root.querySelectorAll(".tx-ms-wire-row")].map((r) => [r.querySelector("em")!.textContent, r.querySelector("span")!.textContent]));
    };
    expect(rows(0).body).toBe(RESERVE_JSON);
    expect(rows(1).body).toBe(hex(grpcFrame(encodeMessage(RESERVE_FIELDS))));
  });
});
