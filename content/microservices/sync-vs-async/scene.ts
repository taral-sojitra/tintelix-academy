import type { SceneSpec } from "@tintelix/schema";

const ASK = ["s_in", "s_pay", "s_stock"];
const REPLY = [{ flow: "s_answer", weight: "answerPct" }, { flow: "s_error", weight: "timeoutPct" }];
const one = (flows: string[]) => flows.map((flow) => ({ flow, weight: 1 }));

/**
 * Sync vs async: Orders calls Payments, Stock and Email in turn (steps 1–2), then publishes an event to a broker
 * that Email reads (step 3); Loyalty and Analytics read it too from step 5. Below, one checkout as a time line.
 */
export const syncAsyncScene: SceneSpec = {
  kind: "board",
  world: { w: 1000, h: 470 },
  bounds: { x: 8, y: 20, w: 984, h: 438 },
  nodes: {
    users: { x: 16, y: 126, w: 170, h: 70, kind: "users", label: "Shoppers", sub: "check out" },
    orders: { x: 240, y: 126, w: 190, h: 70, kind: "app", label: "Orders", sub: "takes the order" },
    payments: { x: 520, y: 26, w: 200, h: 58, kind: "app", label: "Payments", sub: "charges the card" },
    stock: { x: 520, y: 96, w: 200, h: 58, kind: "app", label: "Stock", sub: "reserves the items" },
    broker: { x: 520, y: 222, w: 200, h: 88, kind: "services", label: "Message broker", sub: "holds OrderPlaced", hidden: true },
    email: { x: 790, y: 106, w: 190, h: 58, kind: "app", label: "Email", sub: "sends the receipt" },
    loyalty: { x: 790, y: 172, w: 190, h: 58, kind: "app", label: "Loyalty", sub: "adds points", hidden: true },
    analytics: { x: 790, y: 238, w: 190, h: 58, kind: "app", label: "Analytics", sub: "counts sales", hidden: true },
    timeline: { x: 16, y: 318, w: 968, h: 136, kind: "curve", label: "One checkout, start to finish", sub: "what the shopper waits for" },
  },
  wires: {
    u_o: { from: [186, 161], to: [240, 161], straight: true },
    o_pay: { from: [430, 140], to: [520, 55] },
    o_st: { from: [430, 152], to: [520, 125] },
    o_em: { from: [430, 178], to: [790, 152] },
    o_br: { from: [430, 184], to: [520, 268] },
    br_em: { from: [720, 258], to: [790, 158] },
    br_lo: { from: [720, 268], to: [790, 201] },
    br_an: { from: [720, 278], to: [790, 267] },
  },
  board: {
    legend: [["cyan", "call and wait"], ["green", "answer"], ["violet", "event"], ["red", "error"]],
    flows: {
      s_in: { from: "users", path: [{ wire: "u_o", dir: 1, at: "orders" }], color: "cyan" },
      s_answer: { from: "orders", path: [{ wire: "u_o", dir: -1, at: "users" }], color: "green", float: { at: "users", text: "order confirmed", color: "green", chance: 0.4 } },
      s_error: { from: "orders", path: [{ wire: "u_o", dir: -1, at: "users" }], color: "red", float: { at: "users", text: "timed out", color: "red", chance: 0.6 } },
      s_pay: { from: "orders", path: [{ wire: "o_pay", dir: 1, at: "payments" }], color: "cyan", back: "green", float: { at: "payments", text: "charge", color: "cyan", chance: 0.5 } },
      s_stock: { from: "orders", path: [{ wire: "o_st", dir: 1, at: "stock" }], color: "cyan", back: "green", float: { at: "stock", text: "reserve", color: "cyan", chance: 0.5 } },
      s_email: { from: "orders", path: [{ wire: "o_em", dir: 1, at: "email" }], color: "cyan", back: "green", float: { at: "email", text: "{emailMs}", color: "amber", chance: 0.6 } },
      a_pub: { from: "orders", path: [{ wire: "o_br", dir: 1, at: "broker" }], color: "violet", float: { at: "broker", text: "OrderPlaced", color: "violet", chance: 0.5 } },
      a_email: { from: "broker", path: [{ wire: "br_em", dir: 1, at: "email" }], color: "violet", back: "green" },
      a_loy: { from: "broker", path: [{ wire: "br_lo", dir: 1, at: "loyalty" }], color: "violet", back: "green" },
      a_an: { from: "broker", path: [{ wire: "br_an", dir: 1, at: "analytics" }], color: "violet", back: "green" },
    },
    modes: [
      {
        flows: [...one([...ASK, "s_email"]), ...REPLY],
        sequence: true,
        rate: 1.5,
        tiles: [
          { id: "a", label: "Checkout takes", icon: "timer", hue: "cyan", value: "{checkoutMs}", note: "the sum of every wait" },
          { id: "b", label: "Must all be up", icon: "server", hue: "violet", value: "{syncServices} services", note: "together {syncAvail} of the time" },
          { id: "c", label: "Slowest wait", icon: "hourglass", hue: "amber", value: "Email", note: "{emailMs} for a receipt" },
        ],
      },
      {
        flows: [...one([...ASK, "s_email"]), ...REPLY],
        sequence: true,
        rate: 1.5,
        tiles: [
          { id: "a", label: "Checkouts timing out", icon: "alert", hue: "amber", value: "{timeoutPct}", note: "past {timeoutMs}", moodIf: { output: "timeoutPct", above: 50, mood: "bad" } },
          { id: "b", label: "Checkout takes", icon: "timer", hue: "cyan", value: "{checkoutMs}", note: "Email alone: {emailMs}" },
          { id: "c", label: "Gateway gives up", icon: "hourglass", hue: "violet", value: "{timeoutMs}", note: "the shopper sees an error" },
        ],
      },
      {
        flows: one([...ASK, "a_pub", "s_answer", "a_email"]),
        sequence: true,
        rate: 1.5,
        tiles: [
          { id: "a", label: "Checkout takes", icon: "timer", hue: "green", value: "{checkoutMs}", note: "Email out of the way", mood: "good" },
          { id: "b", label: "Must all be up", icon: "server", hue: "violet", value: "{asyncServices} services", note: "{asyncAvail}, plus the broker" },
          { id: "c", label: "Email", icon: "list", hue: "cyan", value: "Reads events", note: "at its own pace" },
        ],
      },
      {
        flows: one([...ASK, "a_pub", "s_answer"]),
        sequence: true,
        rate: 1.5,
        tiles: [
          { id: "a", label: "Waiting messages", icon: "list", hue: "amber", value: "{backlog}", note: "{downMin} min of orders" },
          { id: "b", label: "Orders lost", icon: "checkCircle", hue: "green", value: "{asyncLost}", note: "the chain would fail {syncFailed}", mood: "good" },
          { id: "c", label: "Caught up in", icon: "timer", hue: "cyan", value: "{catchUpMin} min", note: "once Email is back" },
        ],
      },
      {
        flows: one([...ASK, "a_pub", "s_answer", "a_email", "a_loy", "a_an"]),
        sequence: true,
        rate: 2,
        tiles: [
          { id: "a", label: "Wait for", icon: "hourglass", hue: "cyan", value: "{waitServices} services", note: "Payments and Stock" },
          { id: "b", label: "Told later", icon: "spark", hue: "violet", value: "{laterServices} services", note: "Email, Loyalty, Analytics" },
          { id: "c", label: "Checkout takes", icon: "timer", hue: "green", value: "{checkoutMs}", note: "only the waits that matter" },
        ],
      },
    ],
    widgets: {
      timeline: [{ kind: "custom", name: "chain" }],
      broker: [{ kind: "text", text: "{backlog} messages waiting", when: { output: "emailDown", above: 0.5 } }],
    },
    states: [{ node: "email", cls: "tx-down", when: { output: "emailDown", above: 0.5 } }],
  },
};
