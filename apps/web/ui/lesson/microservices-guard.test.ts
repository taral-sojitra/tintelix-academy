// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { encodeMessage, grpcFrame, hex } from "@tintelix/api";
import { lessons, RESERVE_FIELDS, RESERVE_JSON } from "@tintelix/content";
import type { BoardWidget } from "@tintelix/schema";
import { paintWidget, widgetHtml } from "@tintelix/stage";

const ms = lessons.filter((l) => l.home === "microservices");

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
