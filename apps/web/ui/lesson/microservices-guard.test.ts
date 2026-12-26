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

const SINGULAR = /(?<![\d.,])\b1 (minutes|items|instances|seconds|calls|services|changes|orders|teams|messages|days|partitions|consumers|refunds|events|shoppers|snapshots|cores|pods|replicas|nodes|containers|lines|files|pages|traces|spans|deploys|requests|copies|retries|errors|hops|connections|stores|steps|fields|shipments|receipts|reads|writes|views|rows|jobs|layers|versions|tries|alerts)\b/;

describe("every Microservices step at every slider-end combination", () => {
  it("shows no '1 <plural>', NaN, undefined, Infinity or unfilled {output}, widgets included", () => {
    let checked = 0;
    const problems = new Set<string>();
    for (const l of ms) {
      const board = l.scene.board!;
      const widgets = Object.values(board.widgets ?? {}).flat();
      for (const s of l.steps) {
        const start = { ...l.model.defaults, ...s.model } as Record<string, number>;
        for (const combo of combos(l, s.controls ?? [], start)) {
          const d = l.model.run({ ...start, ...combo });
          const mode = board.modes[Math.min(board.modes.length - 1, Math.max(0, Math.round(d.mode ?? 0)))]!;
          const templates = [
            ...s.text,
            s.note?.text ?? "",
            ...(s.controls ?? []).map((c) => l.controls[c]!.readout ?? ""),
            ...mode.tiles.flatMap((t) => [t.value, t.note]),
            ...(s.changed ?? []).map((x) => x.value ?? ""),
            ...Object.values(board.subs ?? {}),
          ];
          const text = [fillOutputs(templates.join(" | "), d).replaceAll("**", ""), ...widgets.map((w) => widgetText(w, d))].join(" | ");
          for (const re of [SINGULAR, /NaN|undefined|Infinity|\{[A-Za-z][A-Za-z0-9]*\}/]) {
            const m = re.exec(text);
            if (m) problems.add(`${l.id}/${s.id} at ${JSON.stringify(combo)}: …${text.slice(Math.max(0, m.index - 50), m.index + 40)}…`);
          }
          checked++;
        }
      }
    }
    expect([...problems]).toEqual([]);
    expect(checked).toBeGreaterThan(150);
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
