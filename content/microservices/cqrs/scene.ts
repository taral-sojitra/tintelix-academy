import type { SceneSpec } from "@tintelix/schema";

/**
 * CQRS: the shopper writes through Orders to the Orders DB (top row) and, from step 2, reads through a Query API from
 * a My orders read model (bottom row). From step 3, the write side's events reach an event bus whose projectors fill
 * My orders and the ops dashboard. Below, reads and writes up close.
 */
export const cqrsScene: SceneSpec = {
  kind: "board",
  world: { w: 1000, h: 470 },
  bounds: { x: 8, y: 10, w: 984, h: 448 },
  nodes: {
    shopper: { x: 16, y: 120, w: 180, h: 70, kind: "users", label: "Shopper", sub: "buys, then looks" },
    orders: { x: 230, y: 24, w: 200, h: 60, kind: "app", label: "Orders", sub: "takes the order" },
    ordersdb: { x: 500, y: 24, w: 200, h: 60, kind: "db", label: "Orders DB", sub: "normalized tables" },
    bus: { x: 770, y: 24, w: 210, h: 60, kind: "services", label: "Event bus", sub: "OrderPlaced", hidden: true },
    query: { x: 230, y: 196, w: 200, h: 60, kind: "app", label: "Query API", sub: "answers My orders", hidden: true },
    myorders: { x: 500, y: 196, w: 200, h: 60, kind: "db", label: "My orders", sub: "one row per order", hidden: true },
    dash: { x: 770, y: 196, w: 210, h: 60, kind: "db", label: "Ops dashboard", sub: "orders per hour", hidden: true },
    up: { x: 16, y: 290, w: 968, h: 166, kind: "curve", label: "Reads and writes", sub: "what each side does" },
  },
  wires: {
    s_o: { from: [196, 145], to: [230, 54] },
    o_db: { from: [430, 54], to: [500, 54], straight: true },
    db_bus: { from: [700, 54], to: [770, 54], straight: true },
    s_q: { from: [196, 165], to: [230, 226] },
    q_my: { from: [430, 226], to: [500, 226], straight: true },
    b_my: { from: [820, 84], to: [700, 216] },
    b_dash: { from: [905, 84], to: [905, 196], straight: true },
  },
  board: {
    legend: [["cyan", "write"], ["amber", "read"], ["green", "answer"], ["violet", "event"], ["red", "missing"]],
    flows: {
      w: { from: "shopper", path: [{ wire: "s_o", dir: 1, at: "orders" }, { wire: "o_db", dir: 1, at: "ordersdb" }], color: "cyan", back: "green", float: { at: "ordersdb", text: "INSERT order 7001", color: "cyan", chance: 0.4 } },
      r_join: { from: "shopper", path: [{ wire: "s_o", dir: 1, at: "orders" }, { wire: "o_db", dir: 1, at: "ordersdb" }], color: "amber", back: "green", float: { at: "ordersdb", text: "{joinTables}-table JOIN", color: "amber", chance: 0.4 } },
      r: { from: "shopper", path: [{ wire: "s_q", dir: 1, at: "query" }, { wire: "q_my", dir: 1, at: "myorders" }], color: "amber", back: "green", float: { at: "myorders", text: "no join", color: "amber", chance: 0.3 } },
      pub: { from: "ordersdb", path: [{ wire: "db_bus", dir: 1, at: "bus" }], color: "violet", float: { at: "bus", text: "OrderPlaced 7001", color: "violet", chance: 0.5 } },
      p_my: { from: "bus", path: [{ wire: "b_my", dir: 1, at: "myorders" }], color: "violet", float: { at: "myorders", text: "projector adds 7001", color: "violet", chance: 0.5 } },
      p_dash: { from: "bus", path: [{ wire: "b_dash", dir: 1, at: "dash" }], color: "violet" },
      r_miss: { from: "shopper", path: [{ wire: "s_q", dir: 1, at: "query" }, { wire: "q_my", dir: 1, at: "myorders" }], color: "amber", back: "red", float: { at: "myorders", text: "no 7001 yet", color: "red", chance: 0.9 } },
      r_ok: { from: "shopper", path: [{ wire: "s_q", dir: 1, at: "query" }, { wire: "q_my", dir: 1, at: "myorders" }], color: "amber", back: "green", float: { at: "myorders", text: "no 7001 yet; the page has it from the write", color: "green", chance: 0.9 } },
    },
    modes: [
      {
        flows: [{ flow: "w", weight: 1 }, { flow: "r_join", weight: 3 }],
        rate: 2,
        tiles: [
          { id: "a", label: "Each view", icon: "activity", hue: "amber", value: "{joinMs}", note: "joining {joinTables} tables" },
          { id: "b", label: "Database work", icon: "alert", hue: "violet", value: "{joinSec}", note: "every minute, about {joinCores} cores", mood: "bad" },
          { id: "c", label: "Views per order", icon: "users", hue: "cyan", value: "{readRatio}", note: "reads far outnumber writes" },
        ],
      },
      {
        flows: [{ flow: "w", weight: 1 }, { flow: "r", weight: 3 }],
        rate: 2,
        tiles: [
          { id: "a", label: "Each view", icon: "checkCircle", hue: "green", value: "{readMs}", note: "no join, already shaped", mood: "good" },
          { id: "b", label: "Read work", icon: "activity", hue: "violet", value: "{readSec}", note: "every minute, was {joinSec}" },
          { id: "c", label: "Write side", icon: "sheet", hue: "cyan", value: "Unchanged", note: "still checks the rules" },
        ],
      },
      {
        flows: [{ flow: "w", weight: 1 }, { flow: "pub", weight: 1 }, { flow: "p_my", weight: 1 }, { flow: "p_dash", weight: 1 }, { flow: "r", weight: 3 }],
        rate: 2.5,
        tiles: [
          { id: "a", label: "Read models", icon: "list", hue: "violet", value: "{readModels}", note: "one per screen" },
          { id: "b", label: "Fed by", icon: "spark", hue: "cyan", value: "Events", note: "{ordersPerMin} OrderPlaced a minute" },
          { id: "c", label: "A new screen", icon: "replay", hue: "green", value: "New projector", note: "seeded, then follows events" },
        ],
      },
      {
        flows: [{ flow: "w", weight: 1 }, { flow: "r_miss", weight: 1 }, { flow: "pub", weight: 1 }, { flow: "p_my", weight: 1 }],
        sequence: true,
        rate: 1.2,
        tiles: [
          { id: "a", label: "Read model behind", icon: "activity", hue: "violet", value: "{lagMs}", note: "after each write" },
          { id: "b", label: "Miss their new order", icon: "alert", hue: "amber", value: "{missingPct}", note: "of shoppers", mood: "bad" },
          { id: "c", label: "Shoppers a minute", icon: "users", hue: "cyan", value: "{missingPerMin}", note: "who don't see it" },
        ],
      },
      {
        flows: [{ flow: "w", weight: 1 }, { flow: "r_ok", weight: 1 }, { flow: "pub", weight: 1 }, { flow: "p_my", weight: 1 }],
        sequence: true,
        rate: 1.2,
        tiles: [
          { id: "a", label: "Miss their new order", icon: "checkCircle", hue: "green", value: "{missingFixedPct}", note: "the page shows the write's answer", mood: "good" },
          { id: "b", label: "Others see it", icon: "users", hue: "cyan", value: "A moment later", note: "eventual consistency" },
          { id: "c", label: "Read model behind", icon: "activity", hue: "violet", value: "{lagMs}", note: "still, and that's fine" },
        ],
      },
    ],
    widgets: { up: [{ kind: "custom", name: "cqrs" }] },
  },
};
