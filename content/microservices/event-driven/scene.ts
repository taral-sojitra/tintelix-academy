import type { SceneSpec } from "@tintelix/schema";

const one = (flows: string[]) => flows.map((flow) => ({ flow, weight: 1 }));
const SUBSCRIBED = ["pub", "e_pay", "e_st", "e_em", "e_lo", "e_rec"];

/**
 * Event-driven architecture: Orders calls four services itself (step 1), then publishes OrderPlaced to an event bus
 * that five services subscribe to (from step 2); services publish events of their own back to the bus. Below,
 * the events up close.
 */
export const eventDrivenScene: SceneSpec = {
  kind: "board",
  world: { w: 1000, h: 470 },
  bounds: { x: 8, y: 10, w: 984, h: 448 },
  nodes: {
    orders: { x: 16, y: 140, w: 190, h: 70, kind: "app", label: "Orders", sub: "takes the order" },
    bus: { x: 290, y: 120, w: 220, h: 110, kind: "services", label: "Event bus", sub: "topic orders", hidden: true },
    payments: { x: 720, y: 14, w: 260, h: 48, kind: "app", label: "Payments", sub: "takes the money" },
    stock: { x: 720, y: 70, w: 260, h: 48, kind: "app", label: "Stock", sub: "reserves the items" },
    email: { x: 720, y: 126, w: 260, h: 48, kind: "app", label: "Email", sub: "sends the confirmation" },
    loyalty: { x: 720, y: 182, w: 260, h: 48, kind: "app", label: "Loyalty", sub: "adds points" },
    recs: { x: 720, y: 238, w: 260, h: 48, kind: "app", label: "Recommendations", sub: "suggests what's next", hidden: true },
    up: { x: 16, y: 296, w: 968, h: 162, kind: "curve", label: "The events", sub: "what's said, and who hears it" },
  },
  wires: {
    o_pay: { from: [206, 160], to: [720, 38] },
    o_st: { from: [206, 168], to: [720, 94] },
    o_em: { from: [206, 176], to: [720, 150] },
    o_lo: { from: [206, 184], to: [720, 206] },
    o_rec: { from: [206, 192], to: [720, 262] },
    o_bus: { from: [206, 175], to: [290, 175], straight: true },
    b_pay: { from: [510, 150], to: [720, 38] },
    b_st: { from: [510, 163], to: [720, 94] },
    b_em: { from: [510, 176], to: [720, 150] },
    b_lo: { from: [510, 189], to: [720, 206] },
    b_rec: { from: [510, 202], to: [720, 262] },
  },
  board: {
    legend: [["cyan", "call"], ["green", "reply"], ["violet", "event"], ["amber", "call back or repeat"]],
    flows: {
      d_pay: { from: "orders", path: [{ wire: "o_pay", dir: 1, at: "payments" }], color: "cyan", back: "green" },
      d_st: { from: "orders", path: [{ wire: "o_st", dir: 1, at: "stock" }], color: "cyan", back: "green" },
      d_em: { from: "orders", path: [{ wire: "o_em", dir: 1, at: "email" }], color: "cyan", back: "green" },
      d_lo: { from: "orders", path: [{ wire: "o_lo", dir: 1, at: "loyalty" }], color: "cyan", back: "green" },
      pub: { from: "orders", path: [{ wire: "o_bus", dir: 1, at: "bus" }], color: "violet", float: { at: "bus", text: "OrderPlaced", color: "violet", chance: 0.5 } },
      e_pay: { from: "bus", path: [{ wire: "b_pay", dir: 1, at: "payments" }], color: "violet" },
      e_st: { from: "bus", path: [{ wire: "b_st", dir: 1, at: "stock" }], color: "violet" },
      e_em: { from: "bus", path: [{ wire: "b_em", dir: 1, at: "email" }], color: "violet" },
      e_lo: { from: "bus", path: [{ wire: "b_lo", dir: 1, at: "loyalty" }], color: "violet" },
      e_rec: { from: "bus", path: [{ wire: "b_rec", dir: 1, at: "recs" }], color: "violet" },
      c_paid: { from: "payments", path: [{ wire: "b_pay", dir: -1, at: "bus" }], color: "violet", float: { at: "bus", text: "PaymentTaken", color: "violet", chance: 0.7 } },
      c_res: { from: "stock", path: [{ wire: "b_st", dir: -1, at: "bus" }], color: "violet", float: { at: "bus", text: "StockReserved", color: "violet", chance: 0.7 } },
      cb_pay: { from: "payments", path: [{ wire: "o_pay", dir: -1, at: "orders" }], color: "amber", back: "green", small: true, float: { at: "orders", text: "GET /orders/7001", color: "amber", chance: 0.3 } },
      cb_st: { from: "stock", path: [{ wire: "o_st", dir: -1, at: "orders" }], color: "amber", back: "green", small: true },
      cb_em: { from: "email", path: [{ wire: "o_em", dir: -1, at: "orders" }], color: "amber", back: "green", small: true },
      cb_lo: { from: "loyalty", path: [{ wire: "o_lo", dir: -1, at: "orders" }], color: "amber", back: "green", small: true },
      cb_rec: { from: "recs", path: [{ wire: "o_rec", dir: -1, at: "orders" }], color: "amber", back: "green", small: true },
      e_dup: { from: "bus", path: [{ wire: "b_em", dir: 1, at: "email" }], color: "amber", float: { at: "email", text: "9f3c again: sent twice", color: "amber", chance: 0.8 } },
      e_skip: { from: "bus", path: [{ wire: "b_em", dir: 1, at: "email" }], color: "amber", float: { at: "email", text: "9f3c seen: skipped", color: "green", chance: 0.8 } },
    },
    modes: [
      {
        flows: one(["d_pay", "d_st", "d_em", "d_lo"]),
        sequence: true,
        rate: 1.5,
        tiles: [
          { id: "a", label: "Services Orders knows", icon: "users", hue: "amber", value: "{syncKnows}", note: "it calls each one" },
          { id: "b", label: "To add a reader", icon: "wrench", hue: "violet", value: "Change Orders", note: "test and redeploy it" },
          { id: "c", label: "Runs the flow", icon: "target", hue: "cyan", value: "Orders", note: "calling each in turn" },
        ],
      },
      {
        flows: one(SUBSCRIBED),
        sequence: true,
        rate: 2,
        tiles: [
          { id: "a", label: "Services Orders knows", icon: "users", hue: "green", value: "{eventKnows}", note: "it publishes one event", mood: "good" },
          { id: "b", label: "To add a reader", icon: "spark", hue: "violet", value: "Subscribe", note: "Orders unchanged" },
          { id: "c", label: "Subscribers", icon: "list", hue: "cyan", value: "{subscribers}", note: "each reacts on its own" },
        ],
      },
      {
        flows: one(["pub", "e_pay", "c_paid", "e_st", "c_res", "e_em"]),
        sequence: true,
        rate: 1.5,
        tiles: [
          { id: "a", label: "Events in the chain", icon: "arrowRight", hue: "violet", value: "{chainEvents}", note: "each causes the next" },
          { id: "b", label: "Runs the flow", icon: "target", hue: "cyan", value: "No one", note: "each service reacts" },
          { id: "c", label: "To follow one order", icon: "activity", hue: "amber", value: "Tracing", note: "lesson 19" },
        ],
      },
      {
        flows: one([...SUBSCRIBED, "cb_pay", "cb_st", "cb_em", "cb_lo", "cb_rec"]),
        sequence: true,
        rate: 2.5,
        tiles: [
          { id: "a", label: "Thin event", icon: "list", hue: "amber", value: "{thinBytes} bytes", note: "{callbackRate} calls back a minute" },
          { id: "b", label: "Fat event", icon: "blocks", hue: "green", value: "{fatBytes} bytes", note: "no calls back" },
          { id: "c", label: "A fat event costs", icon: "sheet", hue: "violet", value: "A wider contract", note: "every field is a promise" },
        ],
      },
      {
        flows: [{ flow: "pub", weight: 1 }, { flow: "e_em", weight: 1 }, { flow: "e_dup", weight: "dupWeight" }],
        rate: 2,
        tiles: [
          { id: "a", label: "Delivered twice", icon: "replay", hue: "amber", value: "{dupPct}", note: "of events: at least once" },
          { id: "b", label: "Duplicate receipts", icon: "alert", hue: "violet", value: "{dupActed}", note: "a day", mood: "bad" },
          { id: "c", label: "Delivery", icon: "shuffle", hue: "cyan", value: "At least once", note: "Kafka and RabbitMQ alike" },
        ],
      },
      {
        flows: [{ flow: "pub", weight: 1 }, { flow: "e_em", weight: 1 }, { flow: "e_skip", weight: "dupWeight" }],
        rate: 2,
        tiles: [
          { id: "a", label: "Duplicates acted on", icon: "checkCircle", hue: "green", value: "{dupActed}", note: "a day", mood: "good" },
          { id: "b", label: "Still delivered twice", icon: "replay", hue: "amber", value: "{dupPerDay}", note: "a day, now skipped" },
          { id: "c", label: "Remembered", icon: "list", hue: "violet", value: "eventId", note: "recorded, and sent on as a key" },
        ],
      },
    ],
    widgets: { up: [{ kind: "custom", name: "events" }] },
  },
};
