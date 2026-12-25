import type { SceneSpec } from "@tintelix/schema";

const ROW = 146;

/**
 * Service boundaries: shoppers check out through three layer services in a row (step 1), or through Orders,
 * which asks Payments, Stock and Shipping (from step 2). Below, the week's changes and what "Product" means.
 */
export const boundariesScene: SceneSpec = {
  kind: "board",
  world: { w: 1000, h: 470 },
  bounds: { x: 8, y: 22, w: 984, h: 436 },
  nodes: {
    users: { x: 16, y: 108, w: 160, h: 76, kind: "users", label: "Shoppers", sub: "check out" },
    ui: { x: 220, y: 108, w: 220, h: 76, kind: "app", label: "Storefront", sub: "layer: pages" },
    logic: { x: 480, y: 108, w: 220, h: 76, kind: "app", label: "Business logic", sub: "layer: rules" },
    data: { x: 740, y: 108, w: 236, h: 76, kind: "db", label: "Data access", sub: "layer: queries" },
    orders: { x: 260, y: 108, w: 220, h: 76, kind: "app", label: "Orders", sub: "cart and checkout", hidden: true },
    payments: { x: 640, y: 30, w: 236, h: 64, kind: "app", label: "Payments", sub: "charges and refunds", hidden: true },
    stock: { x: 640, y: 114, w: 236, h: 64, kind: "app", label: "Stock", sub: "what's on the shelves", hidden: true },
    shipping: { x: 640, y: 198, w: 236, h: 64, kind: "app", label: "Shipping", sub: "parcels out", hidden: true },
    week: { x: 16, y: 282, w: 474, h: 170, kind: "curve", label: "This week's changes", sub: "services each one touches" },
    product: { x: 510, y: 282, w: 474, h: 170, kind: "curve", label: "What “Product” means", sub: "the fields each team needs" },
  },
  wires: {
    u_ui: { from: [176, ROW], to: [220, ROW], straight: true },
    ui_lg: { from: [440, ROW], to: [480, ROW], straight: true },
    lg_db: { from: [700, ROW], to: [740, ROW], straight: true },
    u_or: { from: [176, ROW], to: [260, ROW], straight: true },
    or_pay: { from: [480, 130], to: [640, 62] },
    or_st: { from: [480, ROW], to: [640, ROW] },
    or_sh: { from: [480, 162], to: [640, 230] },
  },
  board: {
    legend: [["cyan", "checkout"], ["green", "reply"], ["amber", "extra call"], ["violet", "after checkout"]],
    flows: {
      l_check: { from: "users", path: [{ wire: "u_ui", dir: 1, at: "ui" }, { wire: "ui_lg", dir: 1, at: "logic" }], color: "cyan", back: "green" },
      l_lookup: { from: "logic", path: [{ wire: "lg_db", dir: 1, at: "data" }], color: "amber", back: "amber", small: true, float: { at: "data", text: "price? stock?", color: "amber", chance: 0.15 } },
      c_check: { from: "users", path: [{ wire: "u_or", dir: 1, at: "orders" }], color: "cyan", back: "green" },
      c_stock: { from: "orders", path: [{ wire: "or_st", dir: 1, at: "stock" }], color: "cyan", back: "green", float: { at: "stock", text: "reserve {cartItems} items", color: "cyan", chance: 0.6 } },
      c_pay: { from: "orders", path: [{ wire: "or_pay", dir: 1, at: "payments" }], color: "cyan", back: "green", float: { at: "payments", text: "charge", color: "cyan", chance: 0.6 } },
      c_ship: { from: "orders", path: [{ wire: "or_sh", dir: 1, at: "shipping" }], color: "violet", float: { at: "shipping", text: "ship it", color: "violet", chance: 0.6 } },
      c_chat: { from: "orders", path: [{ wire: "or_pay", dir: 1, at: "payments" }], color: "amber", back: "amber", small: true, float: { at: "payments", text: "which discount?", color: "amber", chance: 0.25 } },
    },
    modes: [
      {
        flows: [{ flow: "l_check", weight: 1 }, { flow: "l_lookup", weight: "layerDataCalls" }],
        rate: 4,
        tiles: [
          { id: "a", label: "Services per change", icon: "stack", hue: "amber", value: "{layerServices}", note: "every change crosses all three", mood: "bad" },
          { id: "b", label: "Deploys a week", icon: "replay", hue: "violet", value: "{layerDeploys}", note: "{changesPerWeek} changes × 3" },
          { id: "c", label: "Calls per checkout", icon: "shuffle", hue: "cyan", value: "{layerCalls}", note: "{cartItems} in the cart, two lookups each" },
        ],
      },
      {
        flows: ["c_check", "c_stock", "c_pay", "c_ship"].map((flow) => ({ flow, weight: 1 })),
        sequence: true,
        rate: 1.5,
        tiles: [
          { id: "a", label: "Services per change", icon: "stack", hue: "green", value: "{capServices}", note: "{crossPct} reach a second area", mood: "good" },
          { id: "b", label: "Deploys a week", icon: "replay", hue: "violet", value: "{capDeploys}", note: "most changes ship alone" },
          { id: "c", label: "Calls per checkout", icon: "shuffle", hue: "cyan", value: "{capCalls}", note: "Orders asks Stock and Payments" },
        ],
      },
      {
        flows: ["c_check", "c_stock", "c_pay", "c_ship"].map((flow) => ({ flow, weight: 1 })),
        sequence: true,
        rate: 1.5,
        tiles: [
          { id: "a", label: "One shared Product", icon: "blocks", hue: "amber", value: "{sharedFields} fields", note: "{contexts} teams edit it" },
          { id: "b", label: "Each context needs", icon: "target", hue: "green", value: "{contextFields} fields", note: "at most: only its own" },
          { id: "c", label: "One word", icon: "spark", hue: "violet", value: "{contexts} meanings", note: "name, count, weight, price" },
        ],
      },
      {
        flows: [{ flow: "c_check", weight: 1 }, { flow: "c_stock", weight: 1 }, { flow: "c_pay", weight: 1 }, { flow: "c_ship", weight: 1 }, { flow: "c_chat", weight: "chatWeight" }],
        rate: 3,
        tiles: [
          { id: "a", label: "Two-team changes", icon: "users", hue: "amber", value: "{capCoordinated}", note: "of {changesPerWeek} this week", moodIf: { output: "crossPct", above: 30, mood: "bad" } },
          { id: "b", label: "Deploys a week", icon: "replay", hue: "violet", value: "{capDeploys}", note: "{layerDeploys} if split by layer" },
          { id: "c", label: "Services per change", icon: "stack", hue: "cyan", value: "{capServices}", note: "{crossPct} cross a line" },
        ],
      },
    ],
    widgets: {
      week: [{ kind: "custom", name: "changes" }],
      product: [{ kind: "custom", name: "contexts" }],
    },
  },
};
