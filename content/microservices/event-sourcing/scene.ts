import type { SceneSpec } from "@tintelix/schema";

/**
 * Event sourcing: a customer's app talks to the Accounts service, which keeps a balance in the Accounts table
 * (step 1), then an append-only Event store in its place (from step 2), Snapshots beside it (from step 4) and a
 * Statement read model fed from the store (from step 5). Below, the account up close.
 */
export const eventSourcingScene: SceneSpec = {
  kind: "board",
  world: { w: 1000, h: 470 },
  bounds: { x: 8, y: 10, w: 984, h: 448 },
  nodes: {
    customer: { x: 16, y: 105, w: 200, h: 70, kind: "users", label: "Customer", sub: "checks the balance" },
    accounts: { x: 270, y: 105, w: 200, h: 70, kind: "app", label: "Accounts", sub: "loads the account" },
    table: { x: 540, y: 40, w: 230, h: 70, kind: "db", label: "Accounts table", sub: "one row: the balance" },
    store: { x: 540, y: 40, w: 230, h: 70, kind: "db", label: "Event store", sub: "append-only, per account", hidden: true },
    snaps: { x: 540, y: 160, w: 230, h: 70, kind: "db", label: "Snapshots", sub: "a saved balance", hidden: true },
    statement: { x: 820, y: 40, w: 160, h: 70, kind: "db", label: "Statement", sub: "a read model", hidden: true },
    up: { x: 16, y: 256, w: 968, h: 200, kind: "curve", label: "The account", sub: "what's stored" },
  },
  wires: {
    c_a: { from: [216, 140], to: [270, 140], straight: true },
    a_t: { from: [470, 130], to: [540, 75] },
    a_s: { from: [470, 150], to: [540, 195] },
    s_stm: { from: [770, 75], to: [820, 75], straight: true },
  },
  board: {
    legend: [["cyan", "write"], ["amber", "load"], ["green", "answer"], ["violet", "projection"]],
    subs: { snaps: "every {snapshotEvery} events" },
    flows: {
      upd: { from: "customer", path: [{ wire: "c_a", dir: 1, at: "accounts" }, { wire: "a_t", dir: 1, at: "table" }], color: "cyan", back: "green", float: { at: "table", text: "UPDATE balance", color: "cyan", chance: 0.6 } },
      read0: { from: "customer", path: [{ wire: "c_a", dir: 1, at: "accounts" }, { wire: "a_t", dir: 1, at: "table" }], color: "amber", back: "green", float: { at: "table", text: "balance ₹{balance}", color: "amber", chance: 0.4 } },
      app: { from: "customer", path: [{ wire: "c_a", dir: 1, at: "accounts" }, { wire: "a_t", dir: 1, at: "store" }], color: "cyan", back: "green", float: { at: "store", text: "append MoneyWithdrawn", color: "cyan", chance: 0.6 } },
      load: { from: "customer", path: [{ wire: "c_a", dir: 1, at: "accounts" }, { wire: "a_t", dir: 1, at: "store" }], color: "amber", back: "green", float: { at: "store", text: "replay {eventCount} events", color: "amber", chance: 0.6 } },
      ls: {
        from: "customer",
        path: [{ wire: "c_a", dir: 1, at: "accounts" }, { wire: "a_s", dir: 1, at: "snaps" }, { wire: "a_s", dir: -1, at: "accounts" }, { wire: "a_t", dir: 1, at: "store" }],
        color: "amber",
        back: "green",
        floats: [{ at: "snaps", text: "newest snapshot", color: "amber", chance: 0.7 }, { at: "store", text: "only the events after it", color: "amber", chance: 0.7 }],
      },
      proj: { from: "store", path: [{ wire: "s_stm", dir: 1, at: "statement" }], color: "violet", float: { at: "statement", text: "projector", color: "violet", chance: 0.5 } },
      corr: { from: "accounts", path: [{ wire: "a_t", dir: 1, at: "store" }], color: "cyan", back: "green", float: { at: "store", text: "append DepositCorrected", color: "cyan", chance: 0.8 } },
    },
    modes: [
      {
        flows: [{ flow: "upd", weight: 1 }, { flow: "read0", weight: 2 }],
        rate: 1.5,
        tiles: [
          { id: "a", label: "Stored", icon: "sheet", hue: "cyan", value: "₹{balance}", note: "the total, nothing else" },
          { id: "b", label: "History", icon: "alert", hue: "amber", value: "Overwritten", note: "by every UPDATE", mood: "bad" },
          { id: "c", label: "Why that much?", icon: "users", hue: "violet", value: "Can't say", note: "the table keeps no record" },
        ],
      },
      {
        flows: [{ flow: "app", weight: 1 }],
        rate: 1.2,
        tiles: [
          { id: "a", label: "Balance", icon: "activity", hue: "cyan", value: "₹{balance}", note: "worked out, not stored" },
          { id: "b", label: "Events", icon: "list", hue: "green", value: "{exampleEvents}", note: "appended, never changed", mood: "good" },
          { id: "c", label: "History", icon: "checkCircle", hue: "violet", value: "Is the data", note: "so they can't disagree" },
        ],
      },
      {
        flows: [{ flow: "load", weight: 1 }],
        rate: 1.2,
        tiles: [
          { id: "a", label: "Events on the account", icon: "list", hue: "violet", value: "{eventCount}", note: "replayed on every load" },
          { id: "b", label: "Each load", icon: "alert", hue: "amber", value: "{loadMs}", note: "applying them all", mood: "bad" },
          { id: "c", label: "Grows with", icon: "activity", hue: "cyan", value: "Every change", note: "on every request" },
        ],
      },
      {
        flows: [{ flow: "ls", weight: "hasSnapshot" }, { flow: "load", weight: "noSnapshot" }],
        rate: 1.2,
        tiles: [
          { id: "a", label: "Each load", icon: "checkCircle", hue: "green", value: "{snapLoadMs}", note: "full replay: {loadMs}", mood: "good", moodIf: { output: "snapshots", below: 1, mood: "bad" } },
          { id: "b", label: "Replayed at most", icon: "list", hue: "violet", value: "{snapTail}", note: "events per load" },
          { id: "c", label: "Snapshots stored", icon: "sheet", hue: "cyan", value: "{snapshots}", note: "a cache: delete and replay" },
        ],
      },
      {
        flows: [{ flow: "app", weight: 1 }, { flow: "proj", weight: 1 }],
        sequence: true,
        rate: 1.2,
        tiles: [
          { id: "a", label: "Before the withdrawal", icon: "replay", hue: "cyan", value: "₹{bal3}", note: "replaying the events before it" },
          { id: "b", label: "A new report", icon: "spark", hue: "violet", value: "New projector", note: "over the same events" },
          { id: "c", label: "Projection bug", icon: "wrench", hue: "green", value: "Fix, replay", note: "the events didn't change" },
        ],
      },
      {
        flows: [{ flow: "corr", weight: 1 }],
        rate: 1,
        tiles: [
          { id: "a", label: "Balance", icon: "activity", hue: "cyan", value: "₹{corrected}", note: "after DepositCorrected" },
          { id: "b", label: "Events edited", icon: "checkCircle", hue: "green", value: "None", note: "one more appended", mood: "good" },
          { id: "c", label: "History shows", icon: "list", hue: "violet", value: "Both", note: "the mistake and the fix" },
        ],
      },
    ],
    widgets: { up: [{ kind: "custom", name: "account" }] },
  },
};
