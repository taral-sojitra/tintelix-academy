import { describe, expect, it } from "vitest";
import { MAX_TITLE, faintIn, flowShows, type Lesson } from "@tintelix/schema";
import { fillOutputs } from "@tintelix/schema/format";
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
    expect(written.map((l) => l.id)).toEqual(expect.arrayContaining(["ms-service-boundaries", "ms-database-per-service", "ms-sync-vs-async", "ms-rest-vs-grpc", "ms-service-discovery", "ms-kafka-rabbitmq", "ms-event-driven", "ms-saga", "ms-cqrs", "ms-event-sourcing", "ms-docker", "ms-kubernetes", "ms-service-mesh", "ms-logging-monitoring", "ms-distributed-tracing"]));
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
          return w > 0 && flowShows(f, visible);
        });
        expect(running.length, `${lesson.id}/${step.id}`).toBeGreaterThan(0);
      }
    }
  });
});

describe("the Microservices lessons after the final review", () => {
  const lesson = (slug: string) => lessons.find((l) => l.id === `ms-${slug}`)!;
  const stepText = (slug: string, id: string) => lesson(slug).steps.find((s) => s.id === id)!.text.join(" ");
  const sheet = (slug: string) => lesson(slug).cheatsheet.flatMap((c) => c.text).join(" ");

  it("teaches that a saga is eventually consistent too, not the cure for it", () => {
    const text = stepText("database-per-service", "events");
    expect(text).not.toMatch(/not for money/);
    expect(text).toMatch(/also eventually consistent/);
  });

  it("gives price to Orders, not Payments, and says why Catalog isn't drawn", () => {
    const text = stepText("service-boundaries", "contexts");
    expect(text).toMatch(/Orders says a price and a GST rate/);
    expect(text).not.toMatch(/Payments says a price/);
    expect(text).toMatch(/Catalog/);
  });

  it("defines a bounded context as a boundary for one model, not a part of the business", () => {
    for (const text of [stepText("service-boundaries", "contexts"), sheet("service-boundaries")]) {
      expect(text).not.toMatch(/a part of the business where/);
      expect(text).toMatch(/boundary inside which/);
    }
  });

  it("explains the per-item lookups as function calls turned into network calls", () => {
    expect(stepText("service-boundaries", "by-layer")).toMatch(/function call/);
  });

  it("never says '1 items' with one item in the cart", () => {
    const l = lesson("service-boundaries");
    const d = l.model.run({ ...l.model.defaults, cartItems: 1, mode: 0 });
    const texts = [...l.scene.board!.modes[0]!.tiles.flatMap((t) => [t.value, t.note]), ...l.steps[0]!.text, l.controls.cartItems!.readout ?? ""].map((t) => fillOutputs(t, d));
    for (const t of texts) expect(t).not.toMatch(/\b1 items\b/);
    expect(l.controls.cartItems!.unit).not.toBe("items");
  });

  it("draws the shipping hand-off in its own colour, listed as after checkout, apart from the 2 checkout calls", () => {
    const board = lesson("service-boundaries").scene.board!;
    const ship = board.flows.c_ship!;
    expect(["cyan", "green"]).not.toContain(ship.color);
    expect(board.legend).toContainEqual([ship.color, "after checkout"]);
  });
});

describe("the Microservices lessons' numbers", () => {
  it("never name a rate …PerSec, which the formatter would show as a duration (500 a second as '8 min')", () => {
    for (const l of lessons.filter((x) => x.home === "microservices")) {
      const names = Object.keys(l.model.run(l.model.defaults));
      expect(names.filter((n) => /PerSec$/.test(n)), l.id).toEqual([]);
    }
  });
});

describe("the Microservices lessons after the PR 2 review", () => {
  const lesson = (slug: string) => lessons.find((l) => l.id === `ms-${slug}`)!;
  const step = (slug: string, id: string) => lesson(slug).steps.find((s) => s.id === id)!;
  const words = (slug: string, id: string) => [...step(slug, id).text, step(slug, id).note?.text ?? ""].join(" ");
  const order = (slug: string, mode: number) => lesson(slug).scene.board!.modes[mode]!.flows.map((f) => f.flow);

  it("answers the shopper only after the calls it waited for (lesson 4)", () => {
    const board = lesson("sync-vs-async").scene.board!;
    expect(board.flows.s_in!.back).toBeUndefined();
    for (const mode of [0, 1]) {
      const o = order("sync-vs-async", mode);
      expect(o[0], `mode ${mode}`).toBe("s_in");
      for (const reply of ["s_answer", "s_error"]) expect(o.indexOf(reply), `mode ${mode} ${reply}`).toBeGreaterThan(o.indexOf("s_email"));
    }
    for (const mode of [2, 3, 4]) {
      const o = order("sync-vs-async", mode);
      expect(o.indexOf("s_answer"), `mode ${mode}`).toBeGreaterThan(o.indexOf("a_pub"));
      if (o.includes("a_email")) expect(o.indexOf("s_answer"), `mode ${mode}`).toBeLessThan(o.indexOf("a_email"));
    }
  });

  it("never says '1 minutes' or similar at a slider's ends", () => {
    for (const l of lessons.filter((x) => x.home === "microservices")) {
      for (const s of l.steps) {
        for (const c of s.controls ?? []) {
          for (const v of [l.controls[c]!.min, l.controls[c]!.max]) {
            const d = l.model.run({ ...l.model.defaults, ...s.model, [c]: v });
            const tiles = (l.scene.board?.modes?.[Number(s.model?.mode ?? 0)]?.tiles ?? []).flatMap((t) => [t.value, t.note ?? ""]);
            const changed = (s.changed ?? []).map((x) => x.value ?? "");
            const text = fillOutputs([...s.text, s.note?.text ?? "", l.controls[c]!.readout ?? "", ...tiles, ...changed].join(" | "), d).replaceAll("**", "");
            expect(text, `${l.id}/${s.id} at ${c} = ${v}`).not.toMatch(/\b1 (minutes|items|instances|seconds|calls|services|changes|orders|teams|messages|days|partitions|consumers|refunds|events|shoppers|snapshots|cores|pods|replicas|nodes|containers)\b/);
          }
        }
      }
    }
  });

  it("keeps each step's claims true across its sliders", () => {
    expect(words("sync-vs-async", "slow-email")).not.toMatch(/is breaking the shop/);
    const rg = lesson("rest-vs-grpc");
    expect(rg.controls.slowMs!.min).toBeGreaterThan(rg.model.run(rg.model.defaults).stockBudgetMs!);
    expect(words("rest-vs-grpc", "sticky")).not.toMatch(/by luck|get none at all/);
    expect(words("service-discovery", "tuning")).not.toMatch(/that much more often/);
  });

  it("shows the missed deadline as a failure (lesson 5)", () => {
    const board = lesson("rest-vs-grpc").scene.board!;
    expect(board.flows.req!.fail).toEqual({ at: "orders", share: "deadlinePct" });
    expect(board.flows.d1!.fail).toEqual({ at: "stock1", share: "deadlinePct" });
  });

  it("teaches REST's contract as optional (OpenAPI), the broker as part of async, and why browsers need a gateway", () => {
    expect(words("rest-vs-grpc", "rest")).toMatch(/OpenAPI/);
    expect(words("rest-vs-grpc", "rest")).not.toMatch(/only description/);
    expect(words("sync-vs-async", "publish")).toMatch(/plus the broker/);
    expect(words("rest-vs-grpc", "recap")).toMatch(/trailers/);
  });

  it("states lesson 7's failures as a worst case and watches as removing only the cache's delay", () => {
    expect(words("service-discovery", "crash")).toMatch(/up to \*\*\{crashFailed\}\*\*/);
    expect(words("service-discovery", "tuning")).toMatch(/as soon as the registry drops it/);
  });
});

describe("the event-driven lesson (lesson 10)", () => {
  const lesson = lessons.find((l) => l.id === "ms-event-driven")!;
  const board = lesson.scene.board!;
  const chain = board.modes![2]!.flows.map((f) => String(f.flow));

  it("plays the chain in causal order: each service publishes only after the event it reacts to reaches it", () => {
    expect(board.modes![2]!.sequence).toBe(true);
    expect(chain).toEqual(["pub", "e_pay", "c_paid", "e_st", "c_res", "e_em"]);
    const at = (id: string) => chain.indexOf(id);
    expect(at("e_pay")).toBeLessThan(at("c_paid"));
    expect(at("c_paid")).toBeLessThan(at("e_st"));
    expect(at("e_st")).toBeLessThan(at("c_res"));
    expect(at("c_res")).toBeLessThan(at("e_em"));
    expect(board.flows!.c_paid!.from).toBe("payments");
    expect(board.flows!.c_res!.from).toBe("stock");
  });

  it("has every subscriber call back for a thin event, matching the count in the copy", () => {
    const thin = board.modes![3]!.flows.map((f) => String(f.flow)).filter((f) => f.startsWith("cb_"));
    const out = lesson.model.run({ ...lesson.model.defaults, mode: 3 }) as Record<string, number>;
    expect(thin).toHaveLength(out.subscribers!);
  });
});

describe("the Microservices lessons after the PR 3 review", () => {
  const lesson = (slug: string) => lessons.find((l) => l.home === "microservices" && l.slug === slug)!;
  const words = (slug: string, step: string) => lesson(slug).steps.find((s) => s.id === step)!.text.join(" ");
  const tiles = (slug: string, mode: number) => lesson(slug).scene.board!.modes![mode]!.tiles!.map((t) => `${t.label} ${t.value} ${t.note ?? ""}`).join(" | ");

  it("doesn't promise idempotency a crash would break: the duplicate comes from a missing ack, and the id goes on to the provider as a key", () => {
    expect(words("event-driven", "duplicates")).toMatch(/before it acknowledges/);
    expect(words("event-driven", "duplicates")).not.toMatch(/before recording/);
    expect(words("event-driven", "idempotent")).toMatch(/idempotency key/);
    expect(words("event-driven", "idempotent")).toMatch(/API lesson 17/);
  });

  it("squares lesson 10 with lesson 4: Payments and Stock reacting means the order stays pending", () => {
    expect(words("event-driven", "events")).toMatch(/pending/);
    expect(words("event-driven", "events")).toMatch(/[Ll]esson 4/);
  });

  it("opens lesson 10 with the reader that step 2 then adds, not a fraud check", () => {
    expect(words("event-driven", "calls")).not.toMatch(/fraud/i);
    expect(words("event-driven", "calls")).toMatch(/Recommendations/);
  });

  it("types no counted number into lesson 10's changed lines", () => {
    expect(lesson("event-driven").steps.flatMap((s) => (s.changed ?? []).map((c) => c.value ?? "")).join(" ")).not.toMatch(/\d/);
  });

  it("tells lesson 9's offsets right: replay starts at the oldest kept offset, not 0", () => {
    expect(words("kafka-rabbitmq", "kafka")).toMatch(/\{oldestOffset\}/);
    expect(words("kafka-rabbitmq", "replay")).toMatch(/\{oldestOffset\}/);
    expect(tiles("kafka-rabbitmq", 3)).not.toMatch(/offset 0/);
    expect(JSON.stringify(lesson("kafka-rabbitmq").scene.board!.flows)).not.toMatch(/offset 0/);
  });

  it("says Loyalty was down and has just restarted, the group can read up to its rate, and 5,000 a minute is Analytics' pace, not Kafka's", () => {
    expect(words("kafka-rabbitmq", "kafka")).toMatch(/was down for \{loyaltyDownMin\} min and has just restarted/);
    expect(tiles("kafka-rabbitmq", 2)).toMatch(/down \{loyaltyDownMin\} min/);
    expect(words("kafka-rabbitmq", "partitions")).toMatch(/can read up to \*\*\{groupRate\}\*\*/);
    expect(tiles("kafka-rabbitmq", 4)).toMatch(/Group can read/);
    expect(words("kafka-rabbitmq", "replay")).toMatch(/Analytics consumer processes \{readRate\}/);
    for (const c of Object.values(lesson("kafka-rabbitmq").controls)) expect(c.readout ?? "").not.toMatch(/(?<!up to )\*\*\{groupRate\}\*\*/);
  });
});

describe("the saga lesson (lesson 11)", () => {
  const lesson = lessons.find((l) => l.id === "ms-saga")!;
  const flowsOf = (mode: number) => lesson.scene.board!.modes[mode]!.flows.map((f) => String(f.flow));

  it("compensates only after the failure, releasing stock before refunding the card", () => {
    for (const mode of [1, 2, 4]) {
      const order = flowsOf(mode);
      expect(lesson.scene.board!.modes[mode]!.sequence).toBe(true);
      expect(order.indexOf("f_sh")).toBeGreaterThan(order.indexOf("f_st"));
      expect(order.indexOf("u_st")).toBeGreaterThan(order.indexOf("f_sh"));
      expect(order.some((f) => f.startsWith("u_pay"))).toBe(true);
      expect(order.findIndex((f) => f.startsWith("u_pay"))).toBeGreaterThan(order.indexOf("u_st"));
      expect(order.findIndex((f) => f.startsWith("f_pay"))).toBe(0);
    }
    const four = flowsOf(4);
    expect(four.indexOf("u_pay_retry")).toBeGreaterThan(four.indexOf("u_pay_fail"));
  });

  it("labels the charge in the outage story as made before the outage, and shows the refund failing with a visible label", () => {
    const four = flowsOf(4);
    expect(four[0]).toBe("f_pay_early");
    expect(lesson.scene.board!.flows.f_pay_early!.float!.text).toMatch(/before the outage/);
    const fail = lesson.scene.board!.flows.u_pay_fail!;
    expect(fail.fail).toBeUndefined();
    expect(fail.back).toBe("red");
  });

  it("plays the choreographed undo in causal order over the bus", () => {
    expect(flowsOf(3)).toEqual(["pub", "e_pay", "c_paid", "e_st", "c_res", "e_sh", "c_fail", "e_st2", "c_rel", "e_pay2", "c_ref", "e_ord"]);
    expect(lesson.scene.board!.modes[3]!.sequence).toBe(true);
  });
});

describe("the CQRS lesson (lesson 12)", () => {
  const lesson = lessons.find((l) => l.id === "ms-cqrs")!;
  const board = lesson.scene.board!;
  const flowsOf = (mode: number) => board.modes[mode]!.flows.map((f) => String(f.flow));

  it("in the lag mode, the shopper's read comes back empty before the projection lands", () => {
    expect(board.modes[3]!.sequence).toBe(true);
    expect(flowsOf(3)).toEqual(["w", "r_miss", "pub", "p_my"]);
    expect(board.flows.r_miss!.back).toBe("red");
  });

  it("in the fix mode, the shopper never sees the order missing", () => {
    expect(board.modes[4]!.sequence).toBe(true);
    expect(flowsOf(4)).toEqual(["w", "r_ok", "pub", "p_my"]);
    for (const f of flowsOf(4)) expect(board.flows[f]!.back).not.toBe("red");
  });
});

describe("the event-sourcing lesson (lesson 13)", () => {
  const lesson = lessons.find((l) => l.id === "ms-event-sourcing")!;
  const board = lesson.scene.board!;
  const flowsOf = (mode: number) => board.modes[mode]!.flows.map((f) => String(f.flow));
  const step = (id: string) => lesson.steps.find((s) => s.id === id)!;

  it("swaps the accounts table for the event store once events arrive", () => {
    expect(lesson.scene.nodes.table!.hidden).toBeFalsy();
    expect(lesson.scene.nodes.store!.hidden).toBe(true);
    expect(step("events").scene).toEqual({ add: ["store"], remove: ["table"] });
  });

  it("loads from the newest snapshot, then the events after it, and only then answers the customer", () => {
    expect(flowsOf(3)).toEqual(["ls", "load"]);
    expect(board.modes[3]!.flows.map((f) => f.weight)).toEqual(["hasSnapshot", "noSnapshot"]);
    expect(board.flows.ls!.path.map((h) => h.at)).toEqual(["accounts", "snaps", "accounts", "store"]);
    expect(board.flows.ls!.back).toBe("green");
  });

  it("stays true when the account hasn't reached its first snapshot", () => {
    const d = lesson.model.run({ ...lesson.model.defaults, eventCount: 1000, snapshotEvery: 5000, mode: 3 });
    const step = lesson.steps.find((s) => s.id === "snapshots")!;
    const text = fillOutputs(step.text.join(" "), d).replaceAll("**", "");
    expect(text).toMatch(/if there is one/);
    expect(text).not.toMatch(/instead of/);
    const tiles = board.modes[3]!.tiles;
    expect(tiles.map((t) => t.note).join(" ")).not.toMatch(/after the snapshot/);
    expect(tiles[0]!.moodIf).toEqual({ output: "snapshots", below: 1, mood: "bad" });
  });

  it("fixes a mistake by appending, never by updating", () => {
    expect(flowsOf(5)).toEqual(["corr"]);
    expect(board.flows.corr!.float!.text).toMatch(/^append /);
    expect(JSON.stringify(board.modes.slice(1).map((m) => m.flows))).not.toMatch(/"upd"/);
  });
});

describe("the Microservices lessons after the PR 4 review", () => {
  const ms = lessons.filter((l) => l.home === "microservices");
  const lesson = (slug: string) => ms.find((l) => l.slug === slug)!;
  const words = (slug: string, step: string) => lesson(slug).steps.find((s) => s.id === step)!.text.join(" ");
  const note = (slug: string, step: string) => lesson(slug).steps.find((s) => s.id === step)!.note?.text ?? "";

  it("never hides a flow's label behind a failure that happens every time it plays", () => {
    for (const l of ms) {
      const b = l.scene.board;
      if (!b) continue;
      for (const [id, f] of Object.entries(b.flows)) {
        if (!f.fail || ![f.float, ...(f.floats ?? [])].some((x) => x?.at === f.fail!.at)) continue;
        const shares = b.modes.flatMap((m, mode) => (m.flows.some((x) => x.flow === id) ? [(l.model.run({ ...l.model.defaults, mode }) as Record<string, number>)[f.fail!.share] ?? 0] : []));
        expect(Math.min(...shares), `${l.id} flow ${id}: its label never shows`).toBeLessThan(100);
      }
    }
  });

  it("lesson 11: no claim that no transaction can span databases; follows one failing order; the outage note is true at the default", () => {
    expect(words("saga", "half-done")).not.toMatch(/No transaction can span/);
    expect(words("saga", "half-done")).toMatch(/No single local transaction/);
    expect(lesson("saga").steps.find((s) => s.id === "half-done")!.live).toMatch(/one that fails/);
    expect(note("saga", "compensation-fails")).toMatch(/under \{retryWindowSec\}/);
  });

  it("lesson 12: rebuilding from the log only if it keeps every event; no 'one row' for a customer's page; commands may return what was saved; Orders' own tables and events", () => {
    expect(words("cqrs", "projections")).toMatch(/seed/);
    expect(words("cqrs", "projections")).toMatch(/keeps every event/);
    expect(words("cqrs", "projections")).not.toMatch(/OrderShipped/);
    expect(lesson("cqrs").cheatsheet.flatMap((c) => c.text).join(" ")).toMatch(/seed/);
    expect(JSON.stringify(lesson("cqrs").scene)).not.toMatch(/"one row"/);
    expect(note("cqrs", "split")).toMatch(/what was saved/);
    expect(words("cqrs", "one-model")).toMatch(/its own products/);
    expect(lesson("cqrs").scene.board!.flows.r_ok!.float!.text).toMatch(/page/);
  });

  it("lesson 13: the history table is a side copy that can drift, and a past balance replays the events before the withdrawal", () => {
    expect(words("event-sourcing", "state-only")).not.toMatch(/second write that can fail/);
    expect(words("event-sourcing", "state-only")).toMatch(/side copy/);
    const all = JSON.stringify([lesson("event-sourcing").steps, lesson("event-sourcing").scene]);
    expect(all).not.toMatch(/up to (it|that event)/);
    expect(words("event-sourcing", "projections")).toMatch(/events before it/);
  });
});

describe("the Docker lesson (lesson 15)", () => {
  const lesson = lessons.find((l) => l.id === "ms-docker")!;
  const board = lesson.scene.board!;

  it("shows the kill only when the limit is under the peak", () => {
    expect(board.modes[4]!.flows).toEqual([{ flow: "run_ok", weight: "fitsLimit" }, { flow: "run_oom", weight: "overLimit" }]);
    expect(board.flows.run_oom!.back).toBe("red");
    expect(fillOutputs(board.flows.run_oom!.float!.text, lesson.model.run({ ...lesson.model.defaults, memLimitMb: 384, mode: 4 }))).toBe("exit 137: killed");
    expect(board.flows.run_ok!.back).toBe("green");
    expect(board.states).toContainEqual({ node: "orders", cls: "tx-down", when: { output: "ordersDown", above: 0.5 } });
  });
});

describe("the Kubernetes lesson (lesson 16)", () => {
  const lesson = lessons.find((l) => l.id === "ms-kubernetes")!;
  const board = lesson.scene.board!;
  const flowsOf = (mode: number) => board.modes[mode]!.flows.map((f) => String(f.flow));
  const reaches = (id: string) => board.flows[id]!.path.at(-1)!.at;

  it("sends node-3 only failing calls while it's down", () => {
    expect(board.states).toContainEqual({ node: "node3", cls: "tx-down", when: { output: "node3Down", above: 0.5 } });
    expect(flowsOf(0).filter((f) => reaches(f) === "node3")).toEqual(["h3"]);
    expect(board.flows.h3!.back).toBe("red");
    expect(flowsOf(2).filter((f) => reaches(f) === "node3")).toEqual(["h3_out"]);
    expect(board.flows.h3_out!.back).toBe("red");
    expect(board.modes[2]!.flows.find((f) => f.flow === "h3_out")!.weight).toBe("noPodsLeft");
  });

  it("answers calls only from nodes that hold a pod, at every replica count", () => {
    const pods = { node1: "podsN1", node2: "podsN2", node3: "podsN3" } as const;
    for (let replicas = 1; replicas <= 9; replicas++) {
      for (const mode of [1, 2, 3, 4]) {
        const d = lesson.model.run({ ...lesson.model.defaults, replicas, mode }) as Record<string, number>;
        for (const { flow, weight } of board.modes[mode]!.flows) {
          const f = board.flows[String(flow)]!;
          const at = f.path.at(-1)!.at as keyof typeof pods;
          const w = typeof weight === "number" ? weight : d[weight]!;
          if (!(at in pods) || w <= 0) continue;
          if (f.from === "checkout" && f.back === "green") expect(d[pods[at]], `replicas ${replicas} mode ${mode} ${String(flow)}`).toBeGreaterThan(0);
          if (mode === 1) expect(d[pods[at]], `replicas ${replicas} ${String(flow)}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it("plays the rolling update in order: the new pod is ready before an old one gets SIGTERM", () => {
    expect(board.modes[4]!.sequence).toBe(true);
    expect(flowsOf(4).slice(0, 2)).toEqual(["roll", "roll_term"]);
  });

  it("calls go through the Service once it exists, and the update stops old pods with SIGTERM", () => {
    for (const f of flowsOf(3)) expect(board.flows[f]!.path[0]!.at).toBe("svc");
    expect(flowsOf(4).map((f) => board.flows[f]!.float?.text ?? "").join(" ")).toMatch(/SIGTERM/);
  });
});

describe("the service-mesh lesson (lesson 17)", () => {
  const lesson = lessons.find((l) => l.id === "ms-service-mesh")!;
  const board = lesson.scene.board!;
  const weights = (mode: number) => board.modes[mode]!.flows.map((f) => [String(f.flow), f.weight]);
  const proxies = ["opx", "ppx", "spx", "s2px"];

  it("calls go straight to the services before the mesh, and through proxies after", () => {
    for (const [f] of weights(0)) expect(board.flows[f as string]!.path.some((h) => proxies.includes(h.at))).toBe(false);
    for (const [f] of weights(1).filter(([f]) => String(f).startsWith("m_"))) expect(board.flows[f as string]!.path.map((h) => h.at)).toContain("opx");
  });

  it("splits retries and canary traffic by the model's numbers", () => {
    expect(weights(2)).toEqual([["m_stock", "firstTryOkPct"], ["m_stock_retry", "retriedOkPct"], ["m_stock_fail", "failRetriedPct"]]);
    expect(board.flows.m_stock_fail!.back).toBe("red");
    expect(weights(4)).toEqual([["m_v1", "stablePct"], ["m_v2", "canaryPct"]]);
    expect(board.flows.m_v2!.path.at(-1)!.at).toBe("stock2");
  });

  it("refuses Stock's call at Payments' proxy, before Payments sees it", () => {
    const denied = board.flows.denied!;
    expect(denied.path.at(-1)!.at).toBe("ppx");
    expect(denied.back).toBe("red");
    expect(denied.float!.at).toBe("ppx");
  });
});

describe("the circuit-breaker component", () => {
  it("is in the catalogue and listed by the lessons about breakers", async () => {
    const { components } = await import("../components");
    expect(components.map((c) => c.id)).toContain("circuit-breaker");
    expect(lessons.find((l) => l.id === "ms-service-mesh")!.components).toContain("circuit-breaker");
    expect(lessons.find((l) => l.id === "retries-and-circuit-breakers")!.components).toContain("circuit-breaker");
  });
});

describe("the Microservices lessons after the PR 5 review", () => {
  const ms = lessons.filter((l) => l.home === "microservices");
  const lesson = (slug: string) => ms.find((l) => l.slug === slug)!;
  const words = (slug: string, step: string) => lesson(slug).steps.find((s) => s.id === step)!.text.join(" ");
  const tiles = (slug: string, mode: number) => lesson(slug).scene.board!.modes[mode]!.tiles.map((t) => `${t.label} ${t.value} ${t.note}`).join(" | ");

  it("lesson 15: the cache rule covers copied files; npm ci needs the package files first; limits don't reserve memory", () => {
    expect(words("docker", "layers")).toMatch(/the files it copies/);
    expect(words("docker", "image")).toMatch(/package\.json and package-lock\.json/);
    expect(words("docker", "limits")).toMatch(/if every container's limit must fit/);
  });

  it("lesson 16: step 1 matches its animation; a Service spreads connections; SIGTERM handling as PID 1", () => {
    expect(words("kubernetes", "by-hand")).toMatch(/a third of Checkout's calls/);
    expect(words("kubernetes", "service")).toMatch(/connections, not calls/);
    expect(words("kubernetes", "rolling-update")).toMatch(/PID 1/);
    expect(words("kubernetes", "rolling-update")).toMatch(/keep answering/);
    expect(lesson("kubernetes").scene.board!.modes[4]!.tiles[0]!.moodIf).toEqual({ output: "minReady", below: 1, mood: "bad" });
    expect(tiles("kubernetes", 1)).not.toMatch(/pods asked for/);
    expect(JSON.stringify(lesson("kubernetes").scene.board!.flows.roll_term)).toMatch(/kubelet/);
  });

  it("lesson 17: copies of the plumbing, not retry-policy places; certificates last 24 h; calls are redirected, not sent to localhost", () => {
    expect(words("service-mesh", "in-the-code")).not.toMatch(/places to change for a new retry policy/);
    expect(words("service-mesh", "in-the-code")).toMatch(/copies of this plumbing/);
    expect(words("service-mesh", "mtls")).toMatch(/last \{certTtlSec\}/);
    expect(words("service-mesh", "mtls")).not.toMatch(/renews the certificates every/);
    expect(words("service-mesh", "sidecars")).not.toMatch(/localhost/);
    expect(words("service-mesh", "sidecars")).toMatch(/linkerd2-proxy/);
    expect(words("service-mesh", "retries")).toMatch(/can cap them with a retry budget/);
    expect(words("service-mesh", "cost")).toMatch(/\{hops\} hops/);
    expect(JSON.stringify(lesson("service-mesh").scene)).not.toMatch(/localhost|3 pods/);
    expect(lesson("service-mesh").controls.badFailPct!.min).toBe(30);
    const b = lesson("service-mesh").scene.board!;
    expect([b.flows.m_stock_retry!.float!.at, b.flows.m_stock_fail!.float!.at]).toEqual(["stock", "stock"]);
  });

  it("the circuit-breaker component says half, not most", async () => {
    const { components } = await import("../components");
    expect(JSON.stringify(components.find((c) => c.id === "circuit-breaker"))).not.toMatch(/most recent calls/);
  });
});

describe("the logging and monitoring lesson (lesson 18)", () => {
  const lesson = lessons.find((l) => l.id === "ms-logging-monitoring")!;
  const board = lesson.scene.board!;
  const reaches = (mode: number, node: string) => board.modes[mode]!.flows.map((f) => String(f.flow)).filter((f) => board.flows[f]!.from === node || board.flows[f]!.path.some((h) => h.at === node));

  it("keeps logs on the pods until the log store exists, and scrapes metrics only once Prometheus does", () => {
    expect(lesson.scene.nodes.logstore!.hidden).toBe(true);
    expect(lesson.scene.nodes.metrics!.hidden).toBe(true);
    expect(reaches(0, "logstore")).toEqual([]);
    expect(reaches(1, "logstore").length).toBeGreaterThan(0);
    expect(reaches(2, "metrics")).toEqual([]);
    expect(reaches(3, "metrics").length).toBeGreaterThan(0);
    expect(lesson.steps.find((s) => s.id === "central-logs")!.scene!.add).toContain("logstore");
    expect(lesson.steps.find((s) => s.id === "metrics")!.scene!.add).toContain("metrics");
  });
});

describe("the distributed tracing lesson (lesson 19)", () => {
  const lesson = lessons.find((l) => l.id === "ms-distributed-tracing")!;
  const board = lesson.scene.board!;
  const flowsOf = (mode: number) => board.modes[mode]!.flows.map((f) => String(f.flow));

  it("plays one checkout's calls in order, the fraud check inside payments", () => {
    expect(board.modes[1]!.sequence).toBe(true);
    expect(flowsOf(1)).toEqual(["c_p", "c_s", "c_pay", "c_sh"]);
    expect(board.flows.c_pay!.path.map((h) => h.at)).toEqual(["orders", "payments", "fraud"]);
    expect(board.modes[3]!.sequence).toBeFalsy();
  });

  it("sends spans to the collector only once it exists", () => {
    expect(lesson.scene.nodes.collector!.hidden).toBe(true);
    for (const mode of [0, 1]) for (const f of flowsOf(mode)) expect(board.flows[f]!.path.some((h) => h.at === "collector")).toBe(false);
    expect(lesson.steps.find((s) => s.id === "context")!.scene!.add).toContain("collector");
  });
});

describe("the Microservices lessons after the PR 6 review", () => {
  const ms = lessons.filter((l) => l.home === "microservices");
  const lesson = (slug: string) => ms.find((l) => l.slug === slug)!;
  const words = (slug: string, step: string) => lesson(slug).steps.find((s) => s.id === step)!.text.join(" ");
  const note = (slug: string, step: string) => lesson(slug).steps.find((s) => s.id === step)!.note?.text ?? "";

  it("lesson 18: Payments answers green on normal minutes; only the scattered and request-id steps show the declined card", () => {
    const b = lesson("logging-monitoring").scene.board!;
    const callsOf = (mode: number) => b.modes[mode]!.flows.map((f) => String(f.flow)).filter((f) => b.flows[f]!.from === "gateway");
    for (const mode of [1, 3, 4]) for (const f of callsOf(mode)) expect(b.flows[f]!.back, `mode ${mode} ${f}`).toBe("green");
    expect(b.flows.r_p_ok!.fail).toEqual({ at: "payments", share: "errBasePct" });
    for (const mode of [0, 2]) expect(callsOf(mode).some((f) => b.flows[f]!.back === "red")).toBe(true);
    expect(JSON.stringify(b.modes[2]!.flows.map((f) => b.flows[String(f.flow)]))).not.toMatch(/log on this pod/);
    expect(lesson("logging-monitoring").cheatsheet.flatMap((c) => c.text).join(" ")).toMatch(/false pages: \{falsePages\}/);
  });

  it("lesson 19: step 1 doesn't name the slow hop, every slow-path dashboard is slow, and only our services send spans", () => {
    const b = lesson("distributed-tracing").scene.board!;
    const flows0 = b.modes[0]!.flows.map((f) => b.flows[String(f.flow)]!);
    expect(flows0.some((f) => [f.float, ...(f.floats ?? [])].some((x) => x?.at === "fraud"))).toBe(false);
    expect(b.modes[0]!.flows.map((f) => String(f.flow))).toContain("c_pay_only");
    expect(words("distributed-tracing", "slow-somewhere")).not.toMatch(/looks fine/);
    expect(words("distributed-tracing", "slow-somewhere")).toMatch(/waits on the call below/);
    expect(JSON.stringify(b.modes[0]!.tiles)).not.toMatch(/looks fine/);
    for (const f of Object.values(b.flows)) if (f.path.some((h) => h.at === "collector")) expect(["pricing", "payments"]).toContain(f.from);
    expect(note("distributed-tracing", "spans")).not.toMatch(/whole waterfall shrinks/);
  });

  it("lesson 19: a collector feeds a backend; tail sampling's cost and the logs' reason are stated honestly", () => {
    expect(words("distributed-tracing", "context")).toMatch(/OpenTelemetry Collector/);
    expect(words("distributed-tracing", "context")).toMatch(/backend such as Jaeger or Tempo/);
    expect(lesson("distributed-tracing").scene.nodes.collector!.sub).toMatch(/OpenTelemetry/);
    expect(words("distributed-tracing", "sampling")).toMatch(/every span still/);
    expect(words("distributed-tracing", "connected")).not.toMatch(/timed out and was retried/);
    expect(words("distributed-tracing", "parallel")).toMatch(/needs the total/);
    expect(JSON.stringify(lesson("distributed-tracing").scene.board!.modes[2]!.tiles)).toMatch(/into two traces/);
  });
});

describe("the Microservices lessons after the cleanup", () => {
  const ms = lessons.filter((l) => l.home === "microservices");
  const lesson = (slug: string) => ms.find((l) => l.slug === slug)!;
  const step = (slug: string, id: string) => lesson(slug).steps.find((s) => s.id === id)!;
  const words = (slug: string, id: string) => step(slug, id).text.join(" ");
  const tiles = (slug: string, mode: number) => JSON.stringify(lesson(slug).scene.board!.modes[mode]!.tiles);
  const run = (slug: string, i: Record<string, number> = {}) => lesson(slug).model.run({ ...lesson(slug).model.defaults, ...i });

  it("lesson 2: the wrong-lines step ties the extra calls to the split rules, not to every checkout", () => {
    expect(words("service-boundaries", "wrong-lines")).not.toMatch(/every checkout asks Payments/);
    expect(words("service-boundaries", "wrong-lines")).toMatch(/Checkouts that touch a split rule/);
  });

  it("lesson 4 quotes its counts from the model, not typed numbers", () => {
    expect(tiles("sync-vs-async", 3)).toMatch(/"value":"\{asyncLost\}"/);
    expect(tiles("sync-vs-async", 4)).toMatch(/"value":"\{waitServices\} services".*"value":"\{laterServices\} services"/);
    const d = run("sync-vs-async");
    expect([d.asyncLost, d.waitServices, d.laterServices]).toEqual([0, 2, 3]);
  });

  it("lesson 5 quotes gRPC's frame header from the model", () => {
    expect(words("rest-vs-grpc", "grpc")).toMatch(/plus a header of \{frameBytes\} bytes/);
    expect(run("rest-vs-grpc").frameBytes).toBe(5);
  });

  it("lesson 10's duplicate animation follows the slider", () => {
    const b = lesson("event-driven").scene.board!;
    expect(b.modes[4]!.flows.find((f) => f.flow === "e_dup")!.weight).toBe("dupWeight");
    expect([run("event-driven", { dupPct: 0.1 }).dupWeight, run("event-driven", { dupPct: 5 }).dupWeight]).toEqual([0.01, 0.5]);
  });

  it("lesson 9 names Analytics' group, keeps routing apart from retries, and mentions RabbitMQ Streams", () => {
    expect(words("kafka-rabbitmq", "partitions")).toMatch(/Analytics' group/);
    expect(words("kafka-rabbitmq", "rabbit")).not.toMatch(/to everyone, which suits/);
    expect(words("kafka-rabbitmq", "rabbit")).toMatch(/redelivers it/);
    expect(words("kafka-rabbitmq", "recap")).toMatch(/RabbitMQ Streams/);
  });

  it("the service registry's 90 s is Eureka's default lease, swept every 60 s", async () => {
    const { components } = await import("../components");
    const reg = components.find((c) => c.id === "service-registry")!;
    expect(JSON.stringify(reg.numbers)).toMatch(/90 s by default; evicted on a 60 s sweep/);
  });

  it("draws the Orders–Shipping wires only from the steps that use them (lesson 3), and Stock's refused call only until the canary (lesson 17)", () => {
    const db = lesson("database-per-service").scene.board!;
    expect([db.flows.ask!.faint, db.flows.event!.faint]).toEqual([{ from: 2 }, { from: 3 }]);
    expect(lesson("service-mesh").scene.board!.flows.denied!.faint).toEqual({ from: 3, to: 3 });
  });

  it("lesson 11's model returns only what the lesson shows", () => {
    const d = run("saga");
    for (const k of ["refundsPerMin", "sagaSteps", "undoSteps", "ordersPerDay"]) expect(d, k).not.toHaveProperty(k);
  });
});

describe("the Microservices lessons after the cleanup review", () => {
  const ms = lessons.filter((l) => l.home === "microservices");
  const lesson = (slug: string) => ms.find((l) => l.slug === slug)!;
  const words = (slug: string, id: string) => lesson(slug).steps.find((s) => s.id === id)!.text.join(" ");

  /** The wires the board draws at each step's start: running flows' wires plus idle ones inside their faint window. */
  const drawn = (l: Lesson): Record<string, string[]> => {
    const b = l.scene.board!;
    const visible = new Set(Object.entries(l.scene.nodes).filter(([, n]) => !n.hidden).map(([id]) => id));
    const out: Record<string, string[]> = {};
    for (const s of l.steps) {
      for (const id of s.scene?.add ?? []) visible.add(id);
      for (const id of s.scene?.remove ?? []) visible.delete(id);
      const d = l.model.run({ ...l.model.defaults, ...s.model });
      const m = Math.min(b.modes.length - 1, Math.max(0, Math.round(d.mode ?? 0)));
      const running = b.modes[m]!.flows.map((f) => b.flows[String(f.flow)]!).filter((f) => flowShows(f, visible));
      const known = Object.values(b.flows).filter((f) => flowShows(f, visible) && faintIn(f, m));
      out[s.id] = [...new Set([...running, ...known].flatMap((f) => f.path.map((h) => h.wire)))].sort();
    }
    return out;
  };
  const stepsWith = (slug: string, wire: string) => Object.entries(drawn(lesson(slug))).filter(([, w]) => w.includes(wire)).map(([id]) => id);

  it("lesson 3 draws Shipping's API call from step 3 and the event wire from step 4, recap included", () => {
    expect(stepsWith("database-per-service", "s_o")).toEqual(["own-data", "events", "queries", "recap"]);
    expect(stepsWith("database-per-service", "o_s")).toEqual(["events", "queries", "recap"]);
    expect(words("database-per-service", "recap")).toMatch(/updated by events/);
  });

  it("lesson 17 draws Stock's refused call to Payments only in the step that refuses it", () => {
    expect(stepsWith("service-mesh", "spx_ppx")).toEqual(["mtls"]);
  });

  it("states the copy precisely: lookups, Eureka's real eviction time, one reader per message, a frame header, two teams", async () => {
    expect(words("service-discovery", "tuning")).not.toMatch(/\*\*\{lookupRate\}\*\* lookups/);
    expect(lesson("service-discovery").controls.cacheSec!.readout).not.toMatch(/\*\*\{lookupRate\}\*\* lookups/);
    const { components } = await import("../components");
    expect(JSON.stringify(components.find((c) => c.id === "service-registry")!.numbers)).toMatch(/about 3 min in practice/);
    expect(words("kafka-rabbitmq", "rabbit")).toMatch(/goes to one reader, and RabbitMQ redelivers it if that reader fails before acknowledging/);
    expect(words("kafka-rabbitmq", "rabbit")).not.toMatch(/handled once/);
    expect(words("rest-vs-grpc", "grpc")).toMatch(/a header of \{frameBytes\} bytes/);
    expect(words("service-boundaries", "wrong-lines")).not.toMatch(/\{changesPerWeek\} need two teams/);
    expect(lesson("service-boundaries").controls.crossPct!.readout).not.toMatch(/changes need two teams/);
  });

  it("lesson 10 shows skipped duplicates as often as it showed them arriving", () => {
    const b = lesson("event-driven").scene.board!;
    expect(b.modes[5]!.flows.find((f) => f.flow === "e_skip")!.weight).toBe("dupWeight");
  });
});
