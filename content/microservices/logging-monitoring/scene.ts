import type { SceneSpec } from "@tintelix/schema";

const one = (flows: string[]) => flows.map((flow) => ({ flow, weight: 1 }));
const CALLS = ["r_o", "r_p", "r_s", "r_sh"];
const CALLS_OK = ["r_o", "r_p_ok", "r_s", "r_sh"];
const SCRAPES = ["sc_o", "sc_p", "sc_s", "sc_sh"];

/**
 * Logging and monitoring: the gateway sends requests to Orders, Payments, Stock and Shipping. From step 2 their log
 * lines go to a log store; from step 4 Prometheus scrapes their metrics. Below, logs and metrics up close.
 */
export const loggingScene: SceneSpec = {
  kind: "board",
  world: { w: 1000, h: 470 },
  bounds: { x: 8, y: 10, w: 984, h: 448 },
  nodes: {
    gateway: { x: 16, y: 130, w: 200, h: 64, kind: "app", label: "Gateway", sub: "takes every request" },
    orders: { x: 240, y: 16, w: 190, h: 52, kind: "app", label: "Orders", sub: "pods" },
    payments: { x: 240, y: 80, w: 190, h: 52, kind: "app", label: "Payments", sub: "pods" },
    stock: { x: 240, y: 144, w: 190, h: 52, kind: "app", label: "Stock", sub: "pods" },
    shipping: { x: 240, y: 208, w: 190, h: 52, kind: "app", label: "Shipping", sub: "pods" },
    logstore: { x: 700, y: 40, w: 280, h: 64, kind: "db", label: "Log store", sub: "Loki or Elasticsearch", hidden: true },
    metrics: { x: 700, y: 160, w: 280, h: 64, kind: "db", label: "Metrics", sub: "Prometheus", hidden: true },
    up: { x: 16, y: 280, w: 968, h: 176, kind: "curve", label: "Logs and metrics", sub: "what each service tells you" },
  },
  wires: {
    g_o: { from: [216, 150], to: [240, 42] },
    g_p: { from: [216, 158], to: [240, 106] },
    g_s: { from: [216, 166], to: [240, 170] },
    g_sh: { from: [216, 174], to: [240, 234] },
    o_l: { from: [430, 42], to: [700, 62] },
    p_l: { from: [430, 106], to: [700, 70] },
    s_l: { from: [430, 170], to: [700, 78] },
    sh_l: { from: [430, 234], to: [700, 86] },
    m_o: { from: [700, 176], to: [430, 48] },
    m_p: { from: [700, 186], to: [430, 112] },
    m_s: { from: [700, 196], to: [430, 176] },
    m_sh: { from: [700, 206], to: [430, 240] },
  },
  board: {
    legend: [["cyan", "request"], ["green", "answer"], ["red", "error"], ["violet", "log line"], ["amber", "metrics scrape"]],
    subs: { orders: "{podsEach} pods", payments: "{podsEach} pods", stock: "{podsEach} pods", shipping: "{podsEach} pods" },
    flows: {
      r_o: { from: "gateway", path: [{ wire: "g_o", dir: 1, at: "orders" }], color: "cyan", back: "green" },
      r_p: { from: "gateway", path: [{ wire: "g_p", dir: 1, at: "payments" }], color: "cyan", back: "red", float: { at: "payments", text: "card declined, in a log on this pod", color: "red", chance: 0.5 } },
      r_p_ok: { from: "gateway", path: [{ wire: "g_p", dir: 1, at: "payments" }], color: "cyan", back: "green", fail: { at: "payments", share: "errBasePct" } },
      r_p_red: { from: "gateway", path: [{ wire: "g_p", dir: 1, at: "payments" }], color: "cyan", back: "red" },
      r_s: { from: "gateway", path: [{ wire: "g_s", dir: 1, at: "stock" }], color: "cyan", back: "green" },
      r_sh: { from: "gateway", path: [{ wire: "g_sh", dir: 1, at: "shipping" }], color: "cyan", back: "green" },
      l_o: { from: "orders", path: [{ wire: "o_l", dir: 1, at: "logstore" }], color: "violet" },
      l_p: { from: "payments", path: [{ wire: "p_l", dir: 1, at: "logstore" }], color: "violet", float: { at: "logstore", text: '{"level":"error",…}', color: "violet", chance: 0.5 } },
      l_s: { from: "stock", path: [{ wire: "s_l", dir: 1, at: "logstore" }], color: "violet" },
      l_sh: { from: "shipping", path: [{ wire: "sh_l", dir: 1, at: "logstore" }], color: "violet" },
      l_o2: { from: "orders", path: [{ wire: "o_l", dir: 1, at: "logstore" }], color: "violet", float: { at: "logstore", text: "r-8f2a order 7001 created", color: "violet", chance: 0.5 } },
      l_p2: { from: "payments", path: [{ wire: "p_l", dir: 1, at: "logstore" }], color: "violet", float: { at: "logstore", text: "r-8f2a card declined", color: "red", chance: 0.6 } },
      sc_o: { from: "metrics", path: [{ wire: "m_o", dir: 1, at: "orders" }], color: "amber", back: "green", float: { at: "orders", text: "GET /metrics", color: "amber", chance: 0.3 } },
      sc_p: { from: "metrics", path: [{ wire: "m_p", dir: 1, at: "payments" }], color: "amber", back: "green" },
      sc_s: { from: "metrics", path: [{ wire: "m_s", dir: 1, at: "stock" }], color: "amber", back: "green" },
      sc_sh: { from: "metrics", path: [{ wire: "m_sh", dir: 1, at: "shipping" }], color: "amber", back: "green" },
    },
    modes: [
      {
        flows: one(CALLS),
        rate: 2,
        tiles: [
          { id: "a", label: "Log files to search", icon: "list", hue: "amber", value: "{logFiles}", note: "{services} services × {podsEach} pods" },
          { id: "b", label: "Finding one failure", icon: "clock", hue: "violet", value: "{findSec}", note: "by ssh and grep", mood: "bad" },
          { id: "c", label: "A replaced pod's logs", icon: "alert", hue: "cyan", value: "Gone", note: "with the pod" },
        ],
      },
      {
        flows: one([...CALLS_OK, "l_o", "l_p", "l_s", "l_sh"]),
        rate: 3,
        tiles: [
          { id: "a", label: "Places to search", icon: "db", hue: "green", value: "{logStores}", note: "one log store", mood: "good" },
          { id: "b", label: "Logs a day", icon: "stack", hue: "violet", value: "{gbPerDay} GB", note: "lines per request, per service: {linesPerRequest}" },
          { id: "c", label: "Each line", icon: "sheet", hue: "cyan", value: "JSON", note: "fields you can search" },
        ],
      },
      {
        flows: one(["r_o", "r_p_red", "l_o2", "l_p2", "l_s", "l_sh"]),
        rate: 3,
        tiles: [
          { id: "a", label: "Lines for one checkout", icon: "list", hue: "violet", value: "{requestLines}", note: "across {services} services" },
          { id: "b", label: "Found in", icon: "checkCircle", hue: "green", value: "{centralFindSec}", note: "one search by requestId", mood: "good" },
          { id: "c", label: "The id", icon: "target", hue: "cyan", value: "From the gateway", note: "passed on in a header" },
        ],
      },
      {
        flows: one([...CALLS_OK, ...SCRAPES]),
        rate: 3,
        tiles: [
          { id: "a", label: "Rate", icon: "activity", hue: "cyan", value: "{ratePerMin}", note: "requests a minute" },
          { id: "b", label: "Errors", icon: "alert", hue: "amber", value: "{errBasePct}", note: "on a normal minute" },
          { id: "c", label: "Duration", icon: "timer", hue: "violet", value: "{p99Ms}", note: "p99" },
        ],
      },
      {
        flows: one([...CALLS_OK, ...SCRAPES]),
        rate: 3,
        tiles: [
          { id: "a", label: "False pages", icon: "alert", hue: "amber", value: "{falsePages}", note: "in these 20 minutes", moodIf: { output: "falsePages", above: 0, mood: "bad" } },
          { id: "b", label: "Incident paged after", icon: "clock", hue: "violet", value: "{detectSec}", note: "it began at minute {incidentFrom}" },
          { id: "c", label: "Alert when", icon: "gauge", hue: "cyan", value: "Errors > {thresholdPct}", note: "for {forMin} min straight" },
        ],
      },
    ],
    widgets: { up: [{ kind: "custom", name: "logs" }] },
  },
};
