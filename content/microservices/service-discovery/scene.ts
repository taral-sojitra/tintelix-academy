import type { SceneSpec } from "@tintelix/schema";

const CALLS = ["c1", "c2", "c3"].map((flow) => ({ flow, weight: 1 }));

/**
 * Service discovery: Orders calls a Payments address that's gone (step 1), then looks instances up in a registry
 * that they register with (steps 2–4), then calls one stable name the platform resolves (step 5). Below, the
 * address book Orders works from.
 */
export const discoveryScene: SceneSpec = {
  kind: "board",
  world: { w: 1000, h: 470 },
  bounds: { x: 8, y: 18, w: 984, h: 440 },
  nodes: {
    orders: { x: 16, y: 136, w: 180, h: 70, kind: "app", label: "Orders", sub: "calls Payments" },
    registry: { x: 330, y: 24, w: 220, h: 70, kind: "services", label: "Service registry", sub: "who is where", hidden: true },
    old: { x: 330, y: 196, w: 220, h: 66, kind: "app", label: "10.0.2.15:8080", sub: "gone since the deploy" },
    svc: { x: 330, y: 196, w: 220, h: 66, kind: "lb", label: "payments", sub: "one stable name", hidden: true },
    p1: { x: 740, y: 30, w: 240, h: 58, kind: "app", label: "Payments 1", sub: "10.0.2.31:8080" },
    p2: { x: 740, y: 112, w: 240, h: 58, kind: "app", label: "Payments 2", sub: "10.0.2.32:8080" },
    p3: { x: 740, y: 194, w: 240, h: 58, kind: "app", label: "Payments 3", sub: "10.0.2.33:8080" },
    book: { x: 16, y: 286, w: 968, h: 168, kind: "curve", label: "The address book", sub: "where Orders finds Payments" },
  },
  wires: {
    o_old: { from: [196, 178], to: [330, 229] },
    o_reg: { from: [196, 156], to: [330, 59] },
    p1_reg: { from: [740, 52], to: [550, 52], straight: true },
    p2_reg: { from: [740, 134], to: [550, 66] },
    p3_reg: { from: [740, 216], to: [550, 80] },
    o_p1: { from: [196, 164], to: [740, 64] },
    o_p2: { from: [196, 171], to: [740, 141] },
    o_p3: { from: [196, 178], to: [740, 223] },
    o_svc: { from: [196, 186], to: [330, 229] },
    svc_p1: { from: [550, 221], to: [740, 68] },
    svc_p2: { from: [550, 229], to: [740, 148] },
    svc_p3: { from: [550, 237], to: [740, 230] },
  },
  board: {
    legend: [["cyan", "payment call"], ["green", "reply"], ["violet", "registry"]],
    flows: {
      h_call: { from: "orders", path: [{ wire: "o_old", dir: 1, at: "old" }], color: "cyan", back: "green", fail: { at: "old", share: "hardFailPct" } },
      reg1: { from: "p1", path: [{ wire: "p1_reg", dir: 1, at: "registry" }], color: "violet", small: true, float: { at: "registry", text: "heartbeat", color: "violet", chance: 0.2 } },
      reg2: { from: "p2", path: [{ wire: "p2_reg", dir: 1, at: "registry" }], color: "violet", small: true },
      reg3: { from: "p3", path: [{ wire: "p3_reg", dir: 1, at: "registry" }], color: "violet", small: true },
      lookup: { from: "orders", path: [{ wire: "o_reg", dir: 1, at: "registry" }], color: "violet", back: "green", float: { at: "registry", text: "where is Payments?", color: "violet", chance: 0.3 } },
      c1: { from: "orders", path: [{ wire: "o_p1", dir: 1, at: "p1" }], color: "cyan", back: "green" },
      c2: { from: "orders", path: [{ wire: "o_p2", dir: 1, at: "p2" }], color: "cyan", back: "green" },
      c3: { from: "orders", path: [{ wire: "o_p3", dir: 1, at: "p3" }], color: "cyan", back: "green", fail: { at: "p3", share: "deadFailPct" } },
      s1: { from: "orders", path: [{ wire: "o_svc", dir: 1, at: "svc" }, { wire: "svc_p1", dir: 1, at: "p1" }], color: "cyan", back: "green" },
      s2: { from: "orders", path: [{ wire: "o_svc", dir: 1, at: "svc" }, { wire: "svc_p2", dir: 1, at: "p2" }], color: "cyan", back: "green" },
      s3: { from: "orders", path: [{ wire: "o_svc", dir: 1, at: "svc" }, { wire: "svc_p3", dir: 1, at: "p3" }], color: "cyan", back: "green" },
    },
    modes: [
      {
        flows: [{ flow: "h_call", weight: 1 }],
        rate: 2,
        tiles: [
          { id: "a", label: "Calls failing", icon: "alert", hue: "amber", value: "{hardFailPct}", note: "to addresses that are gone", mood: "bad" },
          { id: "b", label: "Failed calls", icon: "activity", hue: "violet", value: "{hardFailed}", note: "while the fix takes {fixMin} min" },
          { id: "c", label: "Payments lives at", icon: "target", hue: "cyan", value: "New addresses", note: "since this morning's deploy" },
        ],
      },
      {
        flows: [{ flow: "reg1", weight: 0.3 }, { flow: "reg2", weight: 0.3 }, { flow: "reg3", weight: 0.3 }, { flow: "lookup", weight: 0.4 }, ...CALLS],
        rate: 3,
        tiles: [
          { id: "a", label: "Instances listed", icon: "list", hue: "violet", value: "{instances}", note: "each registered itself" },
          { id: "b", label: "Lookups a second", icon: "shuffle", hue: "cyan", value: "{lookupRate}", note: "from {callers} Orders instances" },
          { id: "c", label: "Calls failing", icon: "checkCircle", hue: "green", value: "{hardFailPct}", note: "addresses looked up", mood: "good" },
        ],
      },
      {
        flows: [{ flow: "reg1", weight: 0.3 }, { flow: "reg2", weight: 0.3 }, { flow: "lookup", weight: 0.4 }, ...CALLS],
        rate: 3,
        tiles: [
          { id: "a", label: "Calls to a dead instance", icon: "alert", hue: "amber", value: "{deadSharePct}", note: "for up to {windowSec}", mood: "bad" },
          { id: "b", label: "Failed calls", icon: "activity", hue: "violet", value: "{crashFailed}", note: "at most: timeout {ttlSec} + cache {cacheSec}" },
          { id: "c", label: "Instances alive", icon: "server", hue: "cyan", value: "{alive} of {instances}", note: "Payments 3 crashed" },
        ],
      },
      {
        flows: [{ flow: "reg1", weight: 0.3 }, { flow: "reg2", weight: 0.3 }, { flow: "lookup", weight: 0.4 }, ...CALLS],
        rate: 3,
        tiles: [
          { id: "a", label: "Failed calls", icon: "activity", hue: "amber", value: "{crashFailed}", note: "at most, over {windowSec}" },
          { id: "b", label: "Lookups a second", icon: "shuffle", hue: "violet", value: "{lookupRate}", note: "from {callers} Orders instances" },
          { id: "c", label: "Orders' cache", icon: "timer", hue: "cyan", value: "{cacheSec}", note: "how old its list can be" },
        ],
      },
      {
        flows: ["s1", "s2", "s3"].map((flow) => ({ flow, weight: 1 })),
        rate: 3,
        tiles: [
          { id: "a", label: "Orders knows", icon: "target", hue: "cyan", value: "One name", note: "payments.shop.svc" },
          { id: "b", label: "Keeps the list", icon: "list", hue: "violet", value: "The platform", note: "DNS and kube-proxy" },
          { id: "c", label: "Balances", icon: "shuffle", hue: "amber", value: "Connections", note: "layer 4, as in lesson 5" },
        ],
      },
    ],
    widgets: { book: [{ kind: "custom", name: "addresses" }] },
    states: [{ node: "p3", cls: "tx-down", when: { output: "crashed", above: 0.5 } }],
  },
};
