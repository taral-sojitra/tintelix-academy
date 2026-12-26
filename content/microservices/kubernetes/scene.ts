import type { SceneSpec } from "@tintelix/schema";

const one = (flows: string[]) => flows.map((flow) => ({ flow, weight: 1 }));

/**
 * Kubernetes: Checkout calls Orders on three nodes, first straight to containers run by hand (step 1), later
 * through a Service (from step 4). The control plane (from step 2) starts and replaces pods on the nodes; node-3
 * dies in steps 1 and 3. Below, the cluster up close.
 */
export const kubernetesScene: SceneSpec = {
  kind: "board",
  world: { w: 1000, h: 470 },
  bounds: { x: 8, y: 10, w: 984, h: 448 },
  nodes: {
    checkout: { x: 16, y: 140, w: 180, h: 64, kind: "app", label: "Checkout", sub: "calls Orders" },
    cp: { x: 250, y: 24, w: 190, h: 64, kind: "services", label: "Control plane", sub: "keeps the count", hidden: true },
    svc: { x: 250, y: 140, w: 190, h: 64, kind: "lb", label: "Service", sub: "orders.shop.svc", hidden: true },
    node1: { x: 520, y: 24, w: 460, h: 60, kind: "app", label: "node-1", sub: "a server" },
    node2: { x: 520, y: 100, w: 460, h: 60, kind: "app", label: "node-2", sub: "a server" },
    node3: { x: 520, y: 176, w: 460, h: 60, kind: "app", label: "node-3", sub: "a server" },
    up: { x: 16, y: 256, w: 968, h: 200, kind: "curve", label: "The cluster", sub: "what's running where" },
  },
  wires: {
    c_n1: { from: [196, 160], to: [520, 54] },
    c_n2: { from: [196, 172], to: [520, 130] },
    c_n3: { from: [196, 184], to: [520, 206] },
    c_s: { from: [196, 172], to: [250, 172], straight: true },
    s_n1: { from: [440, 160], to: [520, 54] },
    s_n2: { from: [440, 172], to: [520, 130] },
    s_n3: { from: [440, 184], to: [520, 206] },
    p_n1: { from: [440, 50], to: [520, 50], straight: true },
    p_n2: { from: [440, 62], to: [520, 124] },
    p_n3: { from: [440, 74], to: [520, 200] },
  },
  board: {
    legend: [["cyan", "call"], ["green", "answer"], ["red", "fails"], ["violet", "control plane"], ["amber", "stop"]],
    states: [{ node: "node3", cls: "tx-down", when: { output: "node3Down", above: 0.5 } }],
    subs: { cp: "replicas: {replicas}" },
    flows: {
      h1: { from: "checkout", path: [{ wire: "c_n1", dir: 1, at: "node1" }], color: "cyan", back: "green" },
      h2: { from: "checkout", path: [{ wire: "c_n2", dir: 1, at: "node2" }], color: "cyan", back: "green" },
      h3: { from: "checkout", path: [{ wire: "c_n3", dir: 1, at: "node3" }], color: "cyan", back: "red", float: { at: "node3", text: "node-3 down since 03:00", color: "red", chance: 0.7 } },
      d1: { from: "cp", path: [{ wire: "p_n1", dir: 1, at: "node1" }], color: "violet", float: { at: "node1", text: "start an orders pod", color: "violet", chance: 0.5 } },
      d2: { from: "cp", path: [{ wire: "p_n2", dir: 1, at: "node2" }], color: "violet", float: { at: "node2", text: "start an orders pod", color: "violet", chance: 0.5 } },
      d3: { from: "cp", path: [{ wire: "p_n3", dir: 1, at: "node3" }], color: "violet", float: { at: "node3", text: "start an orders pod", color: "violet", chance: 0.5 } },
      h3_out: { from: "checkout", path: [{ wire: "c_n3", dir: 1, at: "node3" }], color: "cyan", back: "red", float: { at: "node3", text: "no pods left: Orders is down", color: "red", chance: 0.8 } },
      heal1: { from: "cp", path: [{ wire: "p_n1", dir: 1, at: "node1" }], color: "violet", float: { at: "node1", text: "replace node-3's pods", color: "violet", chance: 0.6 } },
      heal2: { from: "cp", path: [{ wire: "p_n2", dir: 1, at: "node2" }], color: "violet", float: { at: "node2", text: "replace node-3's pods", color: "violet", chance: 0.6 } },
      sv1: { from: "checkout", path: [{ wire: "c_s", dir: 1, at: "svc" }, { wire: "s_n1", dir: 1, at: "node1" }], color: "cyan", back: "green", float: { at: "svc", text: "orders → a ready pod", color: "cyan", chance: 0.3 } },
      sv2: { from: "checkout", path: [{ wire: "c_s", dir: 1, at: "svc" }, { wire: "s_n2", dir: 1, at: "node2" }], color: "cyan", back: "green" },
      sv3: { from: "checkout", path: [{ wire: "c_s", dir: 1, at: "svc" }, { wire: "s_n3", dir: 1, at: "node3" }], color: "cyan", back: "green" },
      roll: { from: "cp", path: [{ wire: "p_n3", dir: 1, at: "node3" }], color: "violet", float: { at: "node3", text: "orders:1.5 pod ready", color: "green", chance: 0.7 } },
      roll_term: { from: "cp", path: [{ wire: "p_n3", dir: 1, at: "node3" }], color: "amber", float: { at: "node3", text: "old pod deleted: the kubelet sends SIGTERM", color: "amber", chance: 0.7 } },
    },
    modes: [
      {
        flows: one(["h1", "h2", "h3"]),
        rate: 2,
        tiles: [
          { id: "a", label: "Copies running", icon: "alert", hue: "amber", value: "{byHandRunning}", note: "of {byHandWanted}, since 03:00", mood: "bad" },
          { id: "b", label: "Fixed in", icon: "clock", hue: "violet", value: "{manualFixSec}", note: "by whoever is on call" },
          { id: "c", label: "Moves to another server", icon: "server", hue: "cyan", value: "No", note: "not by itself" },
        ],
      },
      {
        flows: [{ flow: "d1", weight: "podsN1" }, { flow: "d2", weight: "podsN2" }, { flow: "d3", weight: "podsN3" }],
        sequence: true,
        rate: 1.2,
        tiles: [
          { id: "a", label: "Desired", icon: "target", hue: "violet", value: "{replicas}", note: "asked for" },
          { id: "b", label: "Running", icon: "checkCircle", hue: "green", value: "{replicas}", note: "and kept that way", mood: "good" },
          { id: "c", label: "Placed by", icon: "blocks", hue: "cyan", value: "Scheduler", note: "on nodes with room" },
        ],
      },
      {
        flows: [{ flow: "heal1", weight: 1 }, { flow: "heal2", weight: "healTwo" }, { flow: "h1", weight: "podsN1" }, { flow: "h2", weight: "podsN2" }, { flow: "h3_out", weight: "noPodsLeft" }],
        rate: 2,
        tiles: [
          { id: "a", label: "Pods lost", icon: "alert", hue: "amber", value: "{lostPods}", note: "with node-3" },
          { id: "b", label: "Capacity left", icon: "gauge", hue: "violet", value: "{capacityLeftPct}", note: "until they move, {nodeReplaceSec}", moodIf: { output: "capacityLeftPct", below: 1, mood: "bad" } },
          { id: "c", label: "A deleted pod", icon: "replay", hue: "green", value: "{podReplaceSec}", note: "to replace" },
        ],
      },
      {
        flows: [{ flow: "sv1", weight: "podsN1" }, { flow: "sv2", weight: "podsN2" }, { flow: "sv3", weight: "podsN3" }],
        rate: 2,
        tiles: [
          { id: "a", label: "Address", icon: "lb", hue: "cyan", value: "orders", note: "one name, any pod" },
          { id: "b", label: "Ready pods behind it", icon: "list", hue: "violet", value: "{replicas}", note: "a replaced one has a new IP" },
          { id: "c", label: "Not ready", icon: "pause", hue: "amber", value: "No calls", note: "readiness probe" },
        ],
      },
      {
        flows: [{ flow: "roll", weight: 1 }, { flow: "roll_term", weight: 1 }, { flow: "sv1", weight: "podsN1" }, { flow: "sv2", weight: "podsN2" }, { flow: "sv3", weight: "podsN3" }],
        sequence: true,
        rate: 2,
        tiles: [
          { id: "a", label: "Ready, at least", icon: "checkCircle", hue: "green", value: "{minReady}", note: "out of {replicas}", moodIf: { output: "minReady", below: 1, mood: "bad" } },
          { id: "b", label: "Rollout", icon: "timer", hue: "violet", value: "{rolloutSec}", note: "one wave at a time" },
          { id: "c", label: "Old pods get", icon: "pause", hue: "amber", value: "SIGTERM", note: "then {graceSec} to finish" },
        ],
      },
    ],
    widgets: { up: [{ kind: "custom", name: "cluster" }] },
  },
};
