import type { SceneSpec } from "@tintelix/schema";

const one = (flows: string[]) => flows.map((flow) => ({ flow, weight: 1 }));
const viaOrders = (wire: string, at: string) => [{ wire: "g_o", dir: 1 as const, at: "orders" }, { wire, dir: 1 as const, at }];
const CALLS = ["c_p", "c_s", "c_pay", "c_sh"];

/**
 * Distributed tracing: a checkout enters at the Gateway and Orders calls Pricing, Stock, Payments (which calls the
 * external Fraud check) and Shipping. From step 3 the services send their spans to a Collector. Below, the trace.
 */
export const tracingScene: SceneSpec = {
  kind: "board",
  world: { w: 1000, h: 470 },
  bounds: { x: 8, y: 10, w: 984, h: 448 },
  nodes: {
    gateway: { x: 16, y: 108, w: 180, h: 60, kind: "app", label: "Gateway", sub: "starts the trace" },
    orders: { x: 236, y: 108, w: 164, h: 60, kind: "app", label: "Orders", sub: "the checkout" },
    pricing: { x: 460, y: 10, w: 200, h: 50, kind: "app", label: "Pricing", sub: "the total" },
    stock: { x: 460, y: 64, w: 200, h: 50, kind: "app", label: "Stock", sub: "reserves items" },
    payments: { x: 460, y: 118, w: 200, h: 50, kind: "app", label: "Payments", sub: "takes the money" },
    shipping: { x: 460, y: 172, w: 200, h: 50, kind: "app", label: "Shipping", sub: "quotes delivery" },
    fraud: { x: 720, y: 116, w: 260, h: 56, kind: "edge", label: "Fraud check", sub: "external scorer" },
    collector: { x: 720, y: 10, w: 260, h: 56, kind: "db", label: "Collector", sub: "OpenTelemetry → backend", hidden: true },
    up: { x: 16, y: 226, w: 968, h: 230, kind: "curve", label: "The trace", sub: "one checkout, span by span" },
  },
  wires: {
    g_o: { from: [196, 138], to: [236, 138], straight: true },
    o_p: { from: [400, 126], to: [460, 35] },
    o_s: { from: [400, 132], to: [460, 89] },
    o_pay: { from: [400, 143], to: [460, 143], straight: true },
    o_sh: { from: [400, 150], to: [460, 197] },
    pay_f: { from: [660, 143], to: [720, 143], straight: true },
    p_c: { from: [660, 35], to: [720, 38], straight: true },
    pay_c: { from: [660, 128], to: [760, 66] },
  },
  board: {
    legend: [["cyan", "call"], ["green", "answer"], ["violet", "spans"]],
    flows: {
      c_p: { from: "gateway", path: viaOrders("o_p", "pricing"), color: "cyan", back: "green" },
      c_s: { from: "gateway", path: viaOrders("o_s", "stock"), color: "cyan", back: "green" },
      c_pay: {
        from: "gateway",
        path: [...viaOrders("o_pay", "payments"), { wire: "pay_f", dir: 1, at: "fraud" }],
        color: "cyan",
        back: "green",
        float: { at: "fraud", text: "{slowSelfMs} here", color: "amber", chance: 0.8 },
      },
      c_sh: { from: "gateway", path: viaOrders("o_sh", "shipping"), color: "cyan", back: "green" },
      c_pay_only: { from: "gateway", path: viaOrders("o_pay", "payments"), color: "cyan", back: "green" },
      c_pay_quiet: { from: "gateway", path: [...viaOrders("o_pay", "payments"), { wire: "pay_f", dir: 1, at: "fraud" }], color: "cyan", back: "green" },
      c_pay_ctx: {
        from: "gateway",
        path: [...viaOrders("o_pay", "payments"), { wire: "pay_f", dir: 1, at: "fraud" }],
        color: "cyan",
        back: "green",
        floats: [
          { at: "orders", text: "traceparent: 00-4bf92f35…", color: "cyan", chance: 0.6 },
          { at: "payments", text: "same trace, new parent", color: "cyan", chance: 0.6 },
        ],
      },
      ex: { from: "pricing", path: [{ wire: "p_c", dir: 1, at: "collector" }], color: "violet", float: { at: "collector", text: "spans", color: "violet", chance: 0.3 } },
      ex_pay: { from: "payments", path: [{ wire: "pay_c", dir: 1, at: "collector" }], color: "violet", float: { at: "collector", text: "payments + fraud-check spans", color: "violet", chance: 0.4 } },
      ex_keep: { from: "payments", path: [{ wire: "pay_c", dir: 1, at: "collector" }], color: "violet", float: { at: "collector", text: "keep: slow, or {samplePct} of the rest", color: "violet", chance: 0.5 } },
    },
    modes: [
      {
        flows: [{ flow: "c_p", weight: 1 }, { flow: "c_s", weight: 1 }, { flow: "c_pay_only", weight: 0.8 }, { flow: "c_pay_quiet", weight: 0.2 }, { flow: "c_sh", weight: 1 }],
        rate: 2,
        tiles: [
          { id: "a", label: "Checkout p99", icon: "alert", hue: "amber", value: "{totalMs}", note: "p50 {fastTotalMs}", mood: "bad" },
          { id: "b", label: "Slow checkouts", icon: "activity", hue: "violet", value: "{slowSharePct}", note: "sent to the fraud scorer" },
          { id: "c", label: "Whose time is it?", icon: "target", hue: "cyan", value: "Can't tell", note: "each waits on the next" },
        ],
      },
      {
        flows: one(CALLS),
        sequence: true,
        rate: 1.5,
        tiles: [
          { id: "a", label: "Whole checkout", icon: "timer", hue: "violet", value: "{totalMs}", note: "{spans} spans" },
          { id: "b", label: "Slow hop", icon: "alert", hue: "amber", value: "fraud-check", note: "{slowSelfMs} of its own", mood: "bad" },
          { id: "c", label: "Found by", icon: "checkCircle", hue: "green", value: "One trace", note: "not five dashboards" },
        ],
      },
      {
        flows: [{ flow: "c_pay_ctx", weight: 2 }, { flow: "ex", weight: 1 }, { flow: "ex_pay", weight: 1 }],
        rate: 1.5,
        tiles: [
          { id: "a", label: "Trace id", icon: "list", hue: "violet", value: "4bf92f35…", note: "the same in every span" },
          { id: "b", label: "Header", icon: "sheet", hue: "cyan", value: "traceparent", note: "W3C Trace Context" },
          { id: "c", label: "Drop the header", icon: "alert", hue: "amber", value: "Trace splits", note: "into two traces" },
        ],
      },
      {
        flows: one(CALLS),
        rate: 3,
        tiles: [
          { id: "a", label: "In parallel", icon: "checkCircle", hue: "green", value: "{parTotalMs}", note: "was {totalMs}", mood: "good" },
          { id: "b", label: "Saved", icon: "timer", hue: "violet", value: "{savedMs}", note: "pricing, stock, quote at once" },
          { id: "c", label: "Still the slow hop", icon: "alert", hue: "amber", value: "fraud-check", note: "{slowSelfMs}" },
        ],
      },
      {
        flows: [...one(CALLS), { flow: "ex_keep", weight: 2 }],
        rate: 2.5,
        tiles: [
          { id: "a", label: "Slow traces kept", icon: "alert", hue: "amber", value: "{headSlowKept}", note: "of {slowPerDay}, head sampling {samplePct}" },
          { id: "b", label: "Tail sampling keeps", icon: "checkCircle", hue: "green", value: "{tailSlowKept}", note: "every slow one, {tailMb} MB a day" },
          { id: "c", label: "Keeping everything", icon: "db", hue: "violet", value: "{fullMb} MB", note: "a day" },
        ],
      },
      {
        flows: [...one(CALLS), { flow: "ex", weight: 1 }, { flow: "ex_pay", weight: 1 }],
        rate: 2,
        tiles: [
          { id: "a", label: "Metric", icon: "activity", hue: "cyan", value: "p99 up", note: "says something's wrong" },
          { id: "b", label: "Trace", icon: "target", hue: "violet", value: "fraud-check", note: "says where" },
          { id: "c", label: "Logs", icon: "list", hue: "green", value: "By trace id", note: "say why" },
        ],
      },
    ],
    widgets: { up: [{ kind: "custom", name: "trace" }] },
  },
};
