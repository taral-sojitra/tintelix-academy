import { describe, expect, it } from "vitest";
import { MAX_TITLE } from "@tintelix/schema";
import { getSubject, lessons, lessonSummaries, subjects } from "../index";

const SHARED: [string, number][] = [
  ["monolith-vs-microservices", 1],
  ["api-gateway", 6],
  ["load-balancing", 8],
  ["retries-and-circuit-breakers", 14],
];

describe("the Microservices subject", () => {
  it("lists 19 lessons in the HLD's six modules", () => {
    expect(getSubject("microservices")!.modules.map((m) => m.title)).toEqual(["Foundations", "Communication", "Events", "Resilience", "Deploying", "Observability"]);
    expect(lessonSummaries("microservices")).toHaveLength(19);
  });

  it("links its own lessons under /microservices and the shared ones to System Design", () => {
    const all = lessonSummaries("microservices");
    expect(all[1]).toMatchObject({ id: "ms-service-boundaries", href: "/microservices/service-boundaries", home: "microservices" });
    for (const [slug, order] of SHARED) {
      expect(all.find((l) => l.slug === slug), slug).toMatchObject({ id: slug, order, href: `/system-design/${slug}`, home: "system-design", available: true });
    }
  });

  it("only builds on lessons that come earlier, or on another subject's lessons", () => {
    const order = lessonSummaries("microservices").map((l) => l.id);
    const everywhere = new Set(subjects.flatMap((s) => lessonSummaries(s.id).map((l) => l.id)));
    for (const stub of getSubject("microservices")!.modules.flatMap((m) => m.lessons)) {
      for (const b of stub.buildsOn) {
        if (b.startsWith("ms-")) expect(order.indexOf(b), `${stub.id} builds on ${b}`).toBeLessThan(order.indexOf(stub.id));
        else expect(everywhere.has(b), `${stub.id} builds on ${b}`).toBe(true);
      }
    }
  });

  it("counts each shared lesson once, in System Design", () => {
    const own = subjects.flatMap((s) => lessonSummaries(s.id).filter((l) => l.home === s.id).map((l) => l.id));
    expect(new Set(own).size).toBe(own.length);
    for (const [slug] of SHARED) expect(own.filter((id) => id === slug), slug).toHaveLength(1);
  });

  it("gives every entry a hook title of at most 40 characters", () => {
    for (const l of lessonSummaries("microservices")) {
      expect(l.title, l.id).toBeTruthy();
      expect(l.title!.length, l.id).toBeLessThanOrEqual(MAX_TITLE);
    }
  });
});

describe("the Microservices lessons", () => {
  const written = lessons.filter((l) => l.home === "microservices");

  it("are written for the open entries", () => {
    expect(written.map((l) => l.id)).toEqual(expect.arrayContaining(["ms-service-boundaries", "ms-database-per-service"]));
  });

  it("run a flow through visible boxes at every step, unless the step stands still", () => {
    for (const lesson of written) {
      const board = lesson.scene.board!;
      const visible = new Set(Object.entries(lesson.scene.nodes).filter(([, n]) => !n.hidden).map(([id]) => id));
      for (const step of lesson.steps) {
        for (const id of step.scene?.add ?? []) visible.add(id);
        for (const id of step.scene?.remove ?? []) visible.delete(id);
        if (step.sim?.mode === "none") continue;
        const d = lesson.model.run({ ...lesson.model.defaults, ...step.model });
        const mode = board.modes[Math.min(board.modes.length - 1, Math.max(0, Math.round(d.mode ?? 0)))]!;
        const running = mode.flows.filter(({ flow, weight }) => {
          const f = board.flows[flow]!;
          const w = typeof weight === "number" ? weight : (d[weight] ?? 0);
          return w > 0 && [f.from ?? "users", ...f.path.map((h) => h.at)].every((n) => visible.has(n));
        });
        expect(running.length, `${lesson.id}/${step.id}`).toBeGreaterThan(0);
      }
    }
  });
});
