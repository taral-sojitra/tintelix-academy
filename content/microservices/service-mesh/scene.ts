import type { SceneSpec } from "@tintelix/schema";

const one = (flows: string[]) => flows.map((flow) => ({ flow, weight: 1 }));
const toPayments = [{ wire: "o_opx", dir: 1 as const, at: "opx" }, { wire: "opx_ppx", dir: 1 as const, at: "ppx" }, { wire: "ppx_p", dir: 1 as const, at: "payments" }];
const toStock = [{ wire: "o_opx", dir: 1 as const, at: "opx" }, { wire: "opx_spx", dir: 1 as const, at: "spx" }, { wire: "spx_s", dir: 1 as const, at: "stock" }];

/**
 * Service mesh: Orders calls Payments and Stock, first directly (step 1), then through a sidecar proxy beside each
 * service, configured by a control plane (from step 2). Stock v2 joins for the canary (step 5). Below, who does what.
 */
export const meshScene: SceneSpec = {
  kind: "board",
  world: { w: 1000, h: 470 },
  bounds: { x: 8, y: 10, w: 984, h: 448 },
  nodes: {
    orders: { x: 16, y: 150, w: 170, h: 64, kind: "app", label: "Orders", sub: "Node.js" },
    opx: { x: 196, y: 150, w: 130, h: 64, kind: "lb", label: "proxy", sub: "Envoy", hidden: true },
    cp: { x: 340, y: 16, w: 200, h: 56, kind: "services", label: "Control plane", sub: "Istio", hidden: true },
    ppx: { x: 580, y: 30, w: 130, h: 56, kind: "lb", label: "proxy", sub: "Envoy", hidden: true },
    payments: { x: 720, y: 30, w: 260, h: 56, kind: "app", label: "Payments", sub: "Java" },
    s2px: { x: 580, y: 115, w: 130, h: 56, kind: "lb", label: "proxy", sub: "Envoy", hidden: true },
    stock2: { x: 720, y: 115, w: 260, h: 56, kind: "app", label: "Stock v2", sub: "the new version", hidden: true },
    spx: { x: 580, y: 200, w: 130, h: 56, kind: "lb", label: "proxy", sub: "Envoy", hidden: true },
    stock: { x: 720, y: 200, w: 260, h: 56, kind: "app", label: "Stock", sub: "Go" },
    up: { x: 16, y: 290, w: 968, h: 166, kind: "curve", label: "Who does what", sub: "the mesh's jobs" },
  },
  wires: {
    o_p: { from: [186, 165], to: [720, 58] },
    o_s: { from: [186, 198], to: [720, 228] },
    o_opx: { from: [186, 182], to: [196, 182], straight: true },
    opx_ppx: { from: [326, 168], to: [580, 58] },
    opx_s2px: { from: [326, 182], to: [580, 143] },
    opx_spx: { from: [326, 196], to: [580, 228] },
    ppx_p: { from: [710, 58], to: [720, 58], straight: true },
    s2px_s2: { from: [710, 143], to: [720, 143], straight: true },
    spx_s: { from: [710, 228], to: [720, 228], straight: true },
    cp_opx: { from: [390, 72], to: [261, 150] },
    cp_ppx: { from: [540, 44], to: [580, 50] },
    cp_spx: { from: [500, 72], to: [620, 200] },
    spx_ppx: { from: [690, 200], to: [690, 86], straight: true },
  },
  board: {
    subs: { stock: "Go, {stockPods} pods" },
    legend: [["cyan", "call"], ["green", "answer"], ["red", "fails or refused"], ["violet", "config"], ["amber", "retried"]],
    flows: {
      d_pay: { from: "orders", path: [{ wire: "o_p", dir: 1, at: "payments" }], color: "cyan", back: "green", float: { at: "payments", text: "retries: its own Java library", color: "cyan", chance: 0.4 } },
      d_stock: { from: "orders", path: [{ wire: "o_s", dir: 1, at: "stock" }], color: "cyan", back: "green", float: { at: "stock", text: "TLS: its own Go code", color: "cyan", chance: 0.4 } },
      m_pay: { from: "orders", path: toPayments, color: "cyan", back: "green", float: { at: "opx", text: "redirected to its own proxy", color: "cyan", chance: 0.4 } },
      m_stock: { from: "orders", path: toStock, color: "cyan", back: "green" },
      cfg_o: { from: "cp", path: [{ wire: "cp_opx", dir: 1, at: "opx" }], color: "violet", float: { at: "opx", text: "config", color: "violet", chance: 0.3 } },
      cfg_p: { from: "cp", path: [{ wire: "cp_ppx", dir: 1, at: "ppx" }], color: "violet" },
      cfg_s: { from: "cp", path: [{ wire: "cp_spx", dir: 1, at: "spx" }], color: "violet" },
      m_stock_retry: { from: "orders", path: toStock, color: "amber", back: "green", float: { at: "stock", text: "first try failed: retried", color: "amber", chance: 0.7 } },
      m_stock_fail: { from: "orders", path: toStock, color: "amber", back: "red", float: { at: "stock", text: "failed after two retries", color: "red", chance: 0.9 } },
      m_pay_tls: { from: "orders", path: toPayments, color: "cyan", back: "green", floats: [{ at: "opx", text: "mutual TLS", color: "green", chance: 0.4 }, { at: "ppx", text: "caller is Orders: allowed", color: "green", chance: 0.4 }] },
      denied: { from: "stock", path: [{ wire: "spx_s", dir: -1, at: "spx" }, { wire: "spx_ppx", dir: 1, at: "ppx" }], color: "cyan", back: "red", faint: { from: 3, to: 3 }, float: { at: "ppx", text: "Stock may not call Payments", color: "red", chance: 0.9 } },
      m_v1: { from: "orders", path: toStock, color: "cyan", back: "green" },
      m_v2: { from: "orders", path: [{ wire: "o_opx", dir: 1, at: "opx" }, { wire: "opx_s2px", dir: 1, at: "s2px" }, { wire: "s2px_s2", dir: 1, at: "stock2" }], color: "cyan", back: "green", fail: { at: "stock2", share: "canaryErrPct" }, float: { at: "s2px", text: "{canaryPct} to v2", color: "violet", chance: 0.5 } },
      m_pay_cost: { from: "orders", path: toPayments, color: "cyan", back: "green", floats: [{ at: "opx", text: "+{proxyMs}", color: "amber", chance: 0.4 }, { at: "ppx", text: "+{proxyMs}", color: "amber", chance: 0.4 }] },
      m_stock_cost: { from: "orders", path: toStock, color: "cyan", back: "green" },
    },
    modes: [
      {
        flows: one(["d_pay", "d_stock"]),
        rate: 2,
        tiles: [
          { id: "a", label: "Copies of the plumbing", icon: "alert", hue: "amber", value: "{placesInCode}", note: "{services} services × {concerns} jobs", mood: "bad" },
          { id: "b", label: "Languages", icon: "list", hue: "violet", value: "{languages}", note: "each with its own libraries" },
          { id: "c", label: "Settings", icon: "shuffle", hue: "cyan", value: "Drift apart", note: "every team picks its own" },
        ],
      },
      {
        flows: one(["m_pay", "m_stock", "cfg_o", "cfg_p", "cfg_s"]),
        rate: 2,
        tiles: [
          { id: "a", label: "Places to configure it", icon: "checkCircle", hue: "green", value: "{placesInMesh}", note: "one mesh config", mood: "good" },
          { id: "b", label: "Service code", icon: "sheet", hue: "cyan", value: "Unchanged", note: "calls Payments as before" },
          { id: "c", label: "Proxies", icon: "lb", hue: "violet", value: "One per pod", note: "a sidecar each" },
        ],
      },
      {
        flows: [{ flow: "m_stock", weight: "firstTryOkPct" }, { flow: "m_stock_retry", weight: "retriedOkPct" }, { flow: "m_stock_fail", weight: "failRetriedPct" }],
        rate: 3,
        tiles: [
          { id: "a", label: "Calls failing", icon: "checkCircle", hue: "green", value: "{failRetriedPct}", note: "was {failOncePct} without retries", mood: "good" },
          { id: "b", label: "Extra calls to Stock", icon: "replay", hue: "amber", value: "{extraCallsPct}", note: "the cost of retrying" },
          { id: "c", label: "Bad pod ejected", icon: "pause", hue: "violet", value: "After {ejectAfter} errors", note: "for {ejectSec}" },
        ],
      },
      {
        flows: [{ flow: "m_pay_tls", weight: 2 }, { flow: "denied", weight: 1 }],
        rate: 1.5,
        tiles: [
          { id: "a", label: "Calls between services", icon: "checkCircle", hue: "green", value: "Encrypted", note: "mutual TLS", mood: "good" },
          { id: "b", label: "Certificates last", icon: "clock", hue: "cyan", value: "{certTtlSec}", note: "renewed before they expire" },
          { id: "c", label: "Stock → Payments", icon: "alert", hue: "amber", value: "Refused", note: "only Orders may call" },
        ],
      },
      {
        flows: [{ flow: "m_v1", weight: "stablePct" }, { flow: "m_v2", weight: "canaryPct" }],
        rate: 3,
        tiles: [
          { id: "a", label: "To v2", icon: "shuffle", hue: "violet", value: "{canaryCalls}", note: "calls a minute ({canaryPct})" },
          { id: "b", label: "Errors from v2's bug", icon: "alert", hue: "amber", value: "{canaryErrors}", note: "a minute; {allErrors} with all traffic" },
          { id: "c", label: "Roll back", icon: "replay", hue: "cyan", value: "One change", note: "no redeploy" },
        ],
      },
      {
        flows: one(["m_pay_cost", "m_stock_cost"]),
        rate: 2,
        tiles: [
          { id: "a", label: "Memory for proxies", icon: "gauge", hue: "violet", value: "{sidecarTotalMb} MB", note: "{sidecarMb} MB × {pods} pods" },
          { id: "b", label: "Added per request", icon: "timer", hue: "amber", value: "{requestAddedMs}", note: "{hopAddedMs} a hop, {hops} hops" },
          { id: "c", label: "Something else to run", icon: "wrench", hue: "cyan", value: "Control plane", note: "and its upgrades" },
        ],
      },
    ],
    widgets: { up: [{ kind: "custom", name: "mesh" }] },
  },
};
