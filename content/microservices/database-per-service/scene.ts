import type { SceneSpec } from "@tintelix/schema";

/**
 * Database per service: Orders and Shipping share one database (steps 1–2), then each gets its own (step 3).
 * Between the services, Shipping's API call up and Orders' events down; the support team joins at step 5.
 * Below, a close-up of the table, the queries and the calls.
 */
export const dbPerServiceScene: SceneSpec = {
  kind: "board",
  world: { w: 1000, h: 470 },
  bounds: { x: 8, y: 22, w: 984, h: 436 },
  nodes: {
    users: { x: 16, y: 40, w: 196, h: 70, kind: "users", label: "Shoppers", sub: "place orders" },
    support: { x: 16, y: 196, w: 196, h: 70, kind: "users", label: "Support team", sub: "order + delivery", hidden: true },
    orders: { x: 290, y: 40, w: 210, h: 70, kind: "app", label: "Orders", sub: "service" },
    shipping: { x: 290, y: 196, w: 210, h: 70, kind: "app", label: "Shipping", sub: "service" },
    shared: { x: 640, y: 118, w: 250, h: 70, kind: "db", label: "Shared database", sub: "orders, shipments" },
    ordersDb: { x: 640, y: 40, w: 250, h: 70, kind: "db", label: "Orders database", sub: "only Orders touches it", hidden: true },
    shipDb: { x: 640, y: 196, w: 250, h: 70, kind: "db", label: "Shipping database", sub: "only Shipping touches it", hidden: true },
    data: { x: 16, y: 292, w: 968, h: 158, kind: "curve", label: "Up close", sub: "the table, the queries and the calls" },
  },
  wires: {
    u_o: { from: [212, 75], to: [290, 75], straight: true },
    o_sh: { from: [500, 75], to: [640, 140] },
    s_sh: { from: [500, 231], to: [640, 166] },
    o_odb: { from: [500, 75], to: [640, 75], straight: true },
    s_sdb: { from: [500, 231], to: [640, 231], straight: true },
    s_o: { from: [370, 196], to: [370, 110], straight: true },
    o_s: { from: [420, 110], to: [420, 196], straight: true },
    r_o: { from: [212, 220], to: [290, 96] },
    r_s: { from: [212, 238], to: [290, 238], straight: true },
  },
  board: {
    legend: [["cyan", "request"], ["green", "reply"], ["amber", "Shipping's reads"], ["violet", "between services"]],
    flows: {
      place: { from: "users", path: [{ wire: "u_o", dir: 1, at: "orders" }, { wire: "o_sh", dir: 1, at: "shared" }], color: "cyan", back: "green" },
      shipRead: { from: "shipping", path: [{ wire: "s_sh", dir: 1, at: "shared" }], color: "amber", back: "green", fail: { at: "shared", share: "failPct" }, float: { at: "shared", text: "address?", color: "amber", chance: 0.3 } },
      placeOwn: { from: "users", path: [{ wire: "u_o", dir: 1, at: "orders" }, { wire: "o_odb", dir: 1, at: "ordersDb" }], color: "cyan", back: "green" },
      shipOwn: { from: "shipping", path: [{ wire: "s_sdb", dir: 1, at: "shipDb" }], color: "amber", back: "green" },
      ask: { from: "shipping", path: [{ wire: "s_o", dir: 1, at: "orders" }], color: "violet", back: "green", faint: { from: 2 }, float: { at: "orders", text: "GET /orders/7001", color: "violet", chance: 0.5 } },
      event: { from: "orders", path: [{ wire: "o_s", dir: 1, at: "shipping" }], color: "violet", faint: { from: 3 }, float: { at: "shipping", text: "AddressChanged", color: "violet", chance: 0.6 } },
      rOrders: { from: "support", path: [{ wire: "r_o", dir: 1, at: "orders" }], color: "cyan", back: "green", float: { at: "orders", text: "{ordersMs}", color: "cyan", chance: 0.5 } },
      rShip: { from: "support", path: [{ wire: "r_s", dir: 1, at: "shipping" }], color: "cyan", back: "green", float: { at: "shipping", text: "{shippingMs}", color: "cyan", chance: 0.5 } },
    },
    modes: [
      {
        flows: [{ flow: "place", weight: 2 }, { flow: "shipRead", weight: 1 }],
        rate: 2.5,
        tiles: [
          { id: "a", label: "Databases", icon: "db", hue: "amber", value: "1", note: "Orders and Shipping share it" },
          { id: "b", label: "Who uses orders", icon: "users", hue: "violet", value: "2 teams", note: "Orders writes, Shipping reads" },
          { id: "c", label: "Order + delivery", icon: "timer", hue: "cyan", value: "{joinMs}", note: "one join" },
        ],
      },
      {
        flows: [{ flow: "place", weight: 2 }, { flow: "shipRead", weight: 2 }],
        rate: 3,
        tiles: [
          { id: "a", label: "Orders stuck", icon: "alert", hue: "amber", value: "{failedShipments}", note: "can't ship until the fix", mood: "bad" },
          { id: "b", label: "Time to fix", icon: "timer", hue: "violet", value: "{fixMin} min", note: "notice, find, roll back" },
          { id: "c", label: "Orders an hour", icon: "activity", hue: "cyan", value: "{ordersPerHour}", note: "still being placed" },
        ],
      },
      {
        flows: [{ flow: "placeOwn", weight: 2 }, { flow: "shipOwn", weight: 1 }, { flow: "ask", weight: 1 }],
        rate: 2.5,
        tiles: [
          { id: "a", label: "Orders stuck", icon: "checkCircle", hue: "green", value: "{failedShipments}", note: "the rename stayed in Orders", mood: "good" },
          { id: "b", label: "Databases", icon: "db", hue: "amber", value: "2", note: "one for each service" },
          { id: "c", label: "Shipping reads orders", icon: "shuffle", hue: "violet", value: "Via the API", note: "GET /orders/7001" },
        ],
      },
      {
        flows: [{ flow: "placeOwn", weight: 2 }, { flow: "shipOwn", weight: 1 }, { flow: "event", weight: 1 }],
        rate: 2.5,
        tiles: [
          { id: "a", label: "Copy behind by", icon: "hourglass", hue: "amber", value: "{eventLagMs}", note: "AddressChanged on its way" },
          { id: "b", label: "If Orders is down", icon: "checkCircle", hue: "green", value: "Labels print", note: "from Shipping's own copy", mood: "good" },
          { id: "c", label: "Calls to Orders", icon: "shuffle", hue: "violet", value: "0", note: "for each label" },
        ],
      },
      {
        flows: [{ flow: "rOrders", weight: 1 }, { flow: "rShip", weight: 1 }, { flow: "placeOwn", weight: 1 }, { flow: "shipOwn", weight: 1 }],
        rate: 2.5,
        tiles: [
          { id: "a", label: "One join, shared", icon: "db", hue: "amber", value: "{joinMs}", note: "no longer allowed" },
          { id: "b", label: "Both at once", icon: "timer", hue: "green", value: "{composeMs}", note: "the slower answer" },
          { id: "c", label: "One after the other", icon: "timer", hue: "violet", value: "{composeSerialMs}", note: "{ordersMs} + {shippingMs}" },
        ],
      },
      {
        flows: [{ flow: "placeOwn", weight: 2 }, { flow: "shipOwn", weight: 1 }, { flow: "ask", weight: 1 }, { flow: "event", weight: 1 }],
        rate: 2.5,
        tiles: [
          { id: "a", label: "Databases", icon: "db", hue: "amber", value: "2", note: "one for each service" },
          { id: "b", label: "Shipping reads orders", icon: "shuffle", hue: "violet", value: "API or events", note: "never Orders' tables" },
          { id: "c", label: "Order + delivery", icon: "timer", hue: "green", value: "{composeMs}", note: "ask both at once" },
        ],
      },
    ],
    widgets: { data: [{ kind: "custom", name: "schema" }] },
  },
};
