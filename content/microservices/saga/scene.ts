import type { SceneSpec } from "@tintelix/schema";

const one = (flows: string[]) => flows.map((flow) => ({ flow, weight: 1 }));
const FORWARD = ["f_pay", "f_st", "f_sh"];
const UNDO = [...FORWARD, "u_st", "u_pay"];
const CHOREO = ["pub", "e_pay", "c_paid", "e_st", "c_res", "e_sh", "c_fail", "e_st2", "c_rel", "e_pay2", "c_ref", "e_ord"];

/**
 * The saga pattern: Orders runs an order across Payments, Stock and Shipping (right), first with commands (steps
 * 1–3 and 5), then over an event bus (step 4). Shipping's reply is red: the step that fails. Below, the saga up close.
 */
export const sagaScene: SceneSpec = {
  kind: "board",
  world: { w: 1000, h: 470 },
  bounds: { x: 8, y: 10, w: 984, h: 448 },
  nodes: {
    orders: { x: 16, y: 150, w: 210, h: 70, kind: "app", label: "Orders", sub: "places the order" },
    bus: { x: 300, y: 135, w: 200, h: 100, kind: "services", label: "Event bus", sub: "topic orders", hidden: true },
    payments: { x: 720, y: 40, w: 260, h: 56, kind: "app", label: "Payments", sub: "charges the card" },
    stock: { x: 720, y: 130, w: 260, h: 56, kind: "app", label: "Stock", sub: "reserves the items" },
    shipping: { x: 720, y: 220, w: 260, h: 56, kind: "app", label: "Shipping", sub: "books a courier" },
    up: { x: 16, y: 296, w: 968, h: 160, kind: "curve", label: "The saga", sub: "each step, and its undo" },
  },
  wires: {
    o_pay: { from: [226, 172], to: [720, 68] },
    o_st: { from: [226, 185], to: [720, 158] },
    o_sh: { from: [226, 198], to: [720, 248] },
    o_bus: { from: [226, 185], to: [300, 185], straight: true },
    b_pay: { from: [500, 160], to: [720, 68] },
    b_st: { from: [500, 185], to: [720, 158] },
    b_sh: { from: [500, 210], to: [720, 248] },
  },
  board: {
    legend: [["cyan", "command"], ["green", "done"], ["red", "failed"], ["amber", "undo"], ["violet", "event"]],
    flows: {
      f_pay: { from: "orders", path: [{ wire: "o_pay", dir: 1, at: "payments" }], color: "cyan", back: "green", float: { at: "payments", text: "ChargeCard", color: "cyan", chance: 0.6 } },
      f_st: { from: "orders", path: [{ wire: "o_st", dir: 1, at: "stock" }], color: "cyan", back: "green", float: { at: "stock", text: "ReserveStock", color: "cyan", chance: 0.6 } },
      f_sh: { from: "orders", path: [{ wire: "o_sh", dir: 1, at: "shipping" }], color: "cyan", back: "red", float: { at: "shipping", text: "no courier for 411001", color: "red", chance: 0.8 } },
      u_st: { from: "orders", path: [{ wire: "o_st", dir: 1, at: "stock" }], color: "amber", back: "green", float: { at: "stock", text: "ReleaseStock", color: "amber", chance: 0.8 } },
      u_pay: { from: "orders", path: [{ wire: "o_pay", dir: 1, at: "payments" }], color: "amber", back: "green", float: { at: "payments", text: "RefundCard", color: "amber", chance: 0.8 } },
      f_pay_early: { from: "orders", path: [{ wire: "o_pay", dir: 1, at: "payments" }], color: "cyan", back: "green", float: { at: "payments", text: "ChargeCard, before the outage", color: "cyan", chance: 0.8 } },
      u_pay_fail: { from: "orders", path: [{ wire: "o_pay", dir: 1, at: "payments" }], color: "amber", back: "red", float: { at: "payments", text: "provider down: retry in 1 min", color: "red", chance: 0.9 } },
      u_pay_retry: { from: "orders", path: [{ wire: "o_pay", dir: 1, at: "payments" }], color: "amber", back: "green", small: true, float: { at: "payments", text: "a later retry: refunded", color: "green", chance: 0.8 } },
      pub: { from: "orders", path: [{ wire: "o_bus", dir: 1, at: "bus" }], color: "violet", float: { at: "bus", text: "OrderPlaced", color: "violet", chance: 0.6 } },
      e_pay: { from: "bus", path: [{ wire: "b_pay", dir: 1, at: "payments" }], color: "violet" },
      c_paid: { from: "payments", path: [{ wire: "b_pay", dir: -1, at: "bus" }], color: "violet", float: { at: "bus", text: "PaymentTaken", color: "violet", chance: 0.6 } },
      e_st: { from: "bus", path: [{ wire: "b_st", dir: 1, at: "stock" }], color: "violet" },
      c_res: { from: "stock", path: [{ wire: "b_st", dir: -1, at: "bus" }], color: "violet", float: { at: "bus", text: "StockReserved", color: "violet", chance: 0.6 } },
      e_sh: { from: "bus", path: [{ wire: "b_sh", dir: 1, at: "shipping" }], color: "violet" },
      c_fail: { from: "shipping", path: [{ wire: "b_sh", dir: -1, at: "bus" }], color: "red", float: { at: "bus", text: "ShippingFailed", color: "red", chance: 0.8 } },
      e_st2: { from: "bus", path: [{ wire: "b_st", dir: 1, at: "stock" }], color: "amber" },
      c_rel: { from: "stock", path: [{ wire: "b_st", dir: -1, at: "bus" }], color: "amber", float: { at: "bus", text: "StockReleased", color: "amber", chance: 0.7 } },
      e_pay2: { from: "bus", path: [{ wire: "b_pay", dir: 1, at: "payments" }], color: "amber" },
      c_ref: { from: "payments", path: [{ wire: "b_pay", dir: -1, at: "bus" }], color: "amber", float: { at: "bus", text: "PaymentRefunded", color: "amber", chance: 0.7 } },
      e_ord: { from: "bus", path: [{ wire: "o_bus", dir: -1, at: "orders" }], color: "amber", float: { at: "orders", text: "order cancelled", color: "amber", chance: 0.7 } },
    },
    modes: [
      {
        flows: one(FORWARD),
        sequence: true,
        rate: 1.5,
        tiles: [
          { id: "a", label: "Half-done orders", icon: "alert", hue: "amber", value: "{halfDone}", note: "a day: charged, never shipped", mood: "bad" },
          { id: "b", label: "One transaction across them", icon: "blocks", hue: "violet", value: "None", note: "each service has its own database" },
          { id: "c", label: "Shipping fails", icon: "activity", hue: "cyan", value: "{shipFailPct}", note: "of orders" },
        ],
      },
      {
        flows: one(UNDO),
        sequence: true,
        rate: 1.5,
        tiles: [
          { id: "a", label: "Half-done orders", icon: "checkCircle", hue: "green", value: "{halfDone}", note: "a day", mood: "good" },
          { id: "b", label: "Undo steps", icon: "replay", hue: "amber", value: "{compensationsPerDay}", note: "a day: release and refund" },
          { id: "c", label: "The shopper sees", icon: "users", hue: "violet", value: "Charge, then refund", note: "in-between states show" },
        ],
      },
      {
        flows: one(UNDO),
        sequence: true,
        rate: 1.5,
        tiles: [
          { id: "a", label: "Knows the whole flow", icon: "target", hue: "cyan", value: "Orchestrator", note: "in Orders" },
          { id: "b", label: "Saga state", icon: "sheet", hue: "violet", value: "In a table", note: "one row per order" },
          { id: "c", label: "After a crash", icon: "replay", hue: "green", value: "Carries on", note: "from the recorded step" },
        ],
      },
      {
        flows: one(CHOREO),
        sequence: true,
        rate: 2.5,
        tiles: [
          { id: "a", label: "Knows the whole flow", icon: "target", hue: "amber", value: "No one", note: "each service knows its part" },
          { id: "b", label: "Events for one order", icon: "list", hue: "violet", value: "{sagaEvents}", note: "to trace it (lesson 19)" },
          { id: "c", label: "Suits", icon: "spark", hue: "cyan", value: "Short flows", note: "that rarely change" },
        ],
      },
      {
        flows: one(["f_pay_early", "f_st", "f_sh", "u_st", "u_pay_fail", "u_pay_retry"]),
        sequence: true,
        rate: 1.5,
        tiles: [
          { id: "a", label: "Refunds hit", icon: "alert", hue: "amber", value: "{refundsHit}", note: "by the outage" },
          { id: "b", label: "Retried for", icon: "replay", hue: "violet", value: "{retryWindowSec}", note: "backing off, same key" },
          { id: "c", label: "Left for a person", icon: "users", hue: "cyan", value: "{parkedRefunds}", note: "still failing after that", moodIf: { output: "parkedRefunds", above: 0, mood: "bad" } },
        ],
      },
    ],
    widgets: { up: [{ kind: "custom", name: "saga" }] },
  },
};
