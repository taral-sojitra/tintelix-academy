import type { SceneSpec } from "@tintelix/schema";

const SHARES = [
  { flow: "req", weight: 1 },
  { flow: "c1", weight: "share1Pct" },
  { flow: "c2", weight: "share2Pct" },
  { flow: "c3", weight: "share3Pct" },
];

/**
 * REST vs gRPC: the gateway calls Orders, which reserves stock through a load balancer in front of three Stock
 * instances; each instance's flow is weighted by its share of calls. Below, what one call carries.
 */
export const restGrpcScene: SceneSpec = {
  kind: "board",
  world: { w: 1000, h: 470 },
  bounds: { x: 8, y: 20, w: 984, h: 438 },
  nodes: {
    gateway: { x: 16, y: 124, w: 180, h: 70, kind: "edge", label: "API gateway", sub: "deadline" },
    orders: { x: 250, y: 124, w: 190, h: 70, kind: "app", label: "Orders", sub: "reserves stock" },
    lb: { x: 510, y: 114, w: 190, h: 90, kind: "lb", label: "Load balancer", sub: "picks an instance" },
    stock1: { x: 780, y: 22, w: 200, h: 62, kind: "app", label: "Stock 1", sub: "instance" },
    stock2: { x: 780, y: 120, w: 200, h: 62, kind: "app", label: "Stock 2", sub: "instance" },
    stock3: { x: 780, y: 218, w: 200, h: 62, kind: "app", label: "Stock 3", sub: "instance" },
    onwire: { x: 16, y: 288, w: 968, h: 166, kind: "curve", label: "On the wire", sub: "what one call carries" },
  },
  wires: {
    g_o: { from: [196, 159], to: [250, 159], straight: true },
    o_lb: { from: [440, 159], to: [510, 159], straight: true },
    lb_s1: { from: [700, 149], to: [780, 53] },
    lb_s2: { from: [700, 159], to: [780, 151] },
    lb_s3: { from: [700, 169], to: [780, 249] },
  },
  board: {
    legend: [["cyan", "reserve call"], ["green", "reply"]],
    flows: {
      req: { from: "gateway", path: [{ wire: "g_o", dir: 1, at: "orders" }], color: "cyan", back: "green", fail: { at: "orders", share: "deadlinePct" } },
      c1: { from: "orders", path: [{ wire: "o_lb", dir: 1, at: "lb" }, { wire: "lb_s1", dir: 1, at: "stock1" }], color: "cyan", back: "green" },
      c2: { from: "orders", path: [{ wire: "o_lb", dir: 1, at: "lb" }, { wire: "lb_s2", dir: 1, at: "stock2" }], color: "cyan", back: "green" },
      c3: { from: "orders", path: [{ wire: "o_lb", dir: 1, at: "lb" }, { wire: "lb_s3", dir: 1, at: "stock3" }], color: "cyan", back: "green" },
      d1: { from: "orders", path: [{ wire: "o_lb", dir: 1, at: "lb" }, { wire: "lb_s1", dir: 1, at: "stock1" }], color: "cyan", back: "green", fail: { at: "stock1", share: "deadlinePct" }, float: { at: "lb", text: "{stockBudgetMs} left", color: "amber", chance: 0.6 } },
    },
    modes: [
      {
        flows: SHARES,
        rate: 4,
        tiles: [
          { id: "a", label: "Bytes a call", icon: "list", hue: "amber", value: "{jsonBytes}", note: "of JSON, plus text headers" },
          { id: "b", label: "Connections open", icon: "shuffle", hue: "violet", value: "{h1Conns}", note: "one call at a time each" },
          { id: "c", label: "Contract", icon: "sheet", hue: "cyan", value: "Optional", note: "OpenAPI, if kept up" },
        ],
      },
      {
        flows: SHARES,
        rate: 4,
        tiles: [
          { id: "a", label: "Bytes a call", icon: "list", hue: "green", value: "{protoBytes}", note: "protobuf, plus 5 of framing", mood: "good" },
          { id: "b", label: "Connections open", icon: "shuffle", hue: "violet", value: "{h2Conns}", note: "{inFlight} calls at once" },
          { id: "c", label: "Contract", icon: "sheet", hue: "cyan", value: ".proto file", note: "code generated from it" },
        ],
      },
      {
        flows: [{ flow: "req", weight: 1 }, { flow: "d1", weight: "share1Pct" }, { flow: "c2", weight: "share2Pct" }, { flow: "c3", weight: "share3Pct" }],
        rate: 3,
        tiles: [
          { id: "a", label: "Stock's time left", icon: "hourglass", hue: "cyan", value: "{stockBudgetMs}", note: "of the {deadlineMs} deadline" },
          { id: "b", label: "Wasted with REST", icon: "alert", hue: "amber", value: "{restWastedMs}", note: "after the gateway gave up", moodIf: { output: "restWastedMs", above: 0, mood: "bad" } },
          { id: "c", label: "Wasted with gRPC", icon: "checkCircle", hue: "green", value: "{grpcWastedMs}", note: "Stock stops at the deadline", mood: "good" },
        ],
      },
      {
        flows: SHARES,
        rate: 4,
        tiles: [
          { id: "a", label: "Busiest instance", icon: "gauge", hue: "amber", value: "{busiestPct}", note: "of all calls", moodIf: { output: "busiestPct", above: 50, mood: "bad" } },
          { id: "b", label: "Idle instances", icon: "server", hue: "violet", value: "{idleInstances}", note: "of {stockInstances}" },
          { id: "c", label: "Orders instances", icon: "stack", hue: "cyan", value: "{ordersInstances}", note: "one connection each" },
        ],
      },
      {
        flows: SHARES,
        rate: 4,
        tiles: [
          { id: "a", label: "Busiest instance", icon: "gauge", hue: "green", value: "{busiestPct}", note: "of all calls", mood: "good" },
          { id: "b", label: "Idle instances", icon: "server", hue: "violet", value: "{idleInstances}", note: "of {stockInstances}" },
          { id: "c", label: "Balanced", icon: "shuffle", hue: "cyan", value: "Each call", note: "by a proxy or the client" },
        ],
      },
    ],
    widgets: {
      onwire: [{ kind: "custom", name: "wire" }],
      lb: [
        { kind: "text", text: "per connection", when: { output: "perCall", below: 0.5 } },
        { kind: "text", text: "per call", when: { output: "perCall", above: 0.5 } },
      ],
    },
    subs: { gateway: "deadline {deadlineMs}" },
  },
};
