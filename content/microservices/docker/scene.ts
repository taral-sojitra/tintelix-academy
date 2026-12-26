import type { SceneSpec } from "@tintelix/schema";

/**
 * Docker: Orders goes from the Laptop to the Server, first by copying the code (step 1), then as an image pushed to
 * a Registry and pulled by the server (from step 2). From step 4 the server runs Orders and Search as containers.
 * Below, the image up close.
 */
export const dockerScene: SceneSpec = {
  kind: "board",
  world: { w: 1000, h: 470 },
  bounds: { x: 8, y: 10, w: 984, h: 448 },
  nodes: {
    laptop: { x: 16, y: 60, w: 200, h: 70, kind: "app", label: "Laptop", sub: "builds Orders" },
    registry: { x: 390, y: 20, w: 220, h: 70, kind: "db", label: "Registry", sub: "stores images", hidden: true },
    server: { x: 760, y: 60, w: 220, h: 70, kind: "app", label: "Server", sub: "production" },
    orders: { x: 610, y: 160, w: 180, h: 64, kind: "app", label: "Orders", sub: "a container", hidden: true },
    search: { x: 800, y: 160, w: 180, h: 64, kind: "app", label: "Search", sub: "a container", hidden: true },
    up: { x: 16, y: 250, w: 968, h: 206, kind: "curve", label: "The image", sub: "what's inside, and how it runs" },
  },
  wires: {
    l_s: { from: [216, 105], to: [760, 105] },
    l_r: { from: [216, 80], to: [390, 55] },
    r_s: { from: [610, 55], to: [760, 80] },
    s_o: { from: [810, 130], to: [700, 160] },
    s_s: { from: [900, 130], to: [890, 160] },
  },
  board: {
    legend: [["cyan", "deploy or run"], ["violet", "image"], ["green", "works"], ["red", "fails"]],
    states: [{ node: "orders", cls: "tx-down", when: { output: "ordersDown", above: 0.5 } }],
    flows: {
      copy: { from: "laptop", path: [{ wire: "l_s", dir: 1, at: "server" }], color: "cyan", back: "red", float: { at: "server", text: "libvips 8.10: crash", color: "red", chance: 0.8 } },
      push: { from: "laptop", path: [{ wire: "l_r", dir: 1, at: "registry" }], color: "violet", back: "green", float: { at: "registry", text: "push orders:1.4", color: "violet", chance: 0.7 } },
      pull: { from: "server", path: [{ wire: "r_s", dir: -1, at: "registry" }], color: "violet", back: "green", float: { at: "registry", text: "pull orders:1.4", color: "violet", chance: 0.7 } },
      push_small: { from: "laptop", path: [{ wire: "l_r", dir: 1, at: "registry" }], color: "violet", back: "green", float: { at: "registry", text: "{goodPushMb} MB: only the code layer", color: "green", chance: 0.8 } },
      run_o: { from: "server", path: [{ wire: "s_o", dir: 1, at: "orders" }], color: "cyan", back: "green", float: { at: "orders", text: "PID {innerPid} inside", color: "cyan", chance: 0.5 } },
      run_s: { from: "server", path: [{ wire: "s_s", dir: 1, at: "search" }], color: "cyan", back: "green" },
      run_ok: { from: "server", path: [{ wire: "s_o", dir: 1, at: "orders" }], color: "cyan", back: "green", float: { at: "orders", text: "within {memLimitMb} MB", color: "green", chance: 0.5 } },
      run_oom: { from: "server", path: [{ wire: "s_o", dir: 1, at: "orders" }], color: "cyan", back: "red", float: { at: "orders", text: "exit {exitCode}: killed", color: "red", chance: 0.8 } },
    },
    modes: [
      {
        flows: [{ flow: "copy", weight: 1 }],
        rate: 1,
        tiles: [
          { id: "a", label: "Version differences", icon: "alert", hue: "amber", value: "{envDiffs}", note: "laptop against server", mood: "bad" },
          { id: "b", label: "Deploy", icon: "server", hue: "violet", value: "Crashes", note: "libvips too old" },
          { id: "c", label: "Each server", icon: "wrench", hue: "cyan", value: "Set up by hand", note: "and each one drifts" },
        ],
      },
      {
        flows: [{ flow: "push", weight: 1 }, { flow: "pull", weight: 1 }],
        sequence: true,
        rate: 1,
        tiles: [
          { id: "a", label: "Image", icon: "stack", hue: "violet", value: "{imageMb} MB", note: "in {layerCount} layers" },
          { id: "b", label: "Runs on", icon: "server", hue: "cyan", value: "Any Docker host", note: "laptop, CI, production" },
          { id: "c", label: "Version differences", icon: "checkCircle", hue: "green", value: "{envDiffsFixed}", note: "the same bytes everywhere", mood: "good" },
        ],
      },
      {
        flows: [{ flow: "push_small", weight: 1 }, { flow: "pull", weight: 1 }],
        sequence: true,
        rate: 1,
        tiles: [
          { id: "a", label: "A code change rebuilds", icon: "timer", hue: "green", value: "{goodRebuildSec}", note: "was {badRebuildSec}", mood: "good" },
          { id: "b", label: "Pushed per build", icon: "stack", hue: "violet", value: "{goodPushMb} MB", note: "was {badPushMb} MB" },
          { id: "c", label: "A day of builds", icon: "clock", hue: "cyan", value: "{goodDailySec}", note: "was {badDailySec}" },
        ],
      },
      {
        flows: [{ flow: "run_o", weight: 1 }, { flow: "run_s", weight: 1 }],
        rate: 1.5,
        tiles: [
          { id: "a", label: "Starts in", icon: "bolt", hue: "green", value: "{containerStartSec}", note: "a VM boots in {vmBootSec}", mood: "good" },
          { id: "b", label: "PID inside", icon: "list", hue: "violet", value: "{innerPid}", note: "an ordinary one on the host" },
          { id: "c", label: "Isolated by", icon: "blocks", hue: "cyan", value: "Namespaces", note: "files, network, processes" },
        ],
      },
      {
        flows: [{ flow: "run_ok", weight: "fitsLimit" }, { flow: "run_oom", weight: "overLimit" }],
        rate: 1.2,
        tiles: [
          { id: "a", label: "Memory limit", icon: "gauge", hue: "violet", value: "{memLimitMb} MB", note: "Orders peaks at {peakMb} MB" },
          { id: "b", label: "OOM kills an hour", icon: "alert", hue: "amber", value: "{oomKillsPerHour}", note: "exit code {exitCode}", moodIf: { output: "oomKillsPerHour", above: 0, mood: "bad" } },
          { id: "c", label: "Fit on one host", icon: "server", hue: "cyan", value: "{perHost}", note: "if the limits must fit in {hostGb} GB" },
        ],
      },
    ],
    widgets: { up: [{ kind: "custom", name: "image" }] },
  },
};
