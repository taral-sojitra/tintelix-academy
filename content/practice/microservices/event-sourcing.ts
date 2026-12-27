import type { Question } from "@tintelix/schema";

export const eventSourcingQuestions: Question[] = [
  {
    id: "es-replay-balances",
    lesson: "ms-event-sourcing",
    step: "events",
    level: 1,
    type: "order",
    prompt: "An account's events: opened, deposit ₹5,000, withdraw ₹1,200, deposit ₹800, withdraw ₹2,150. Put the balances in the order a replay produces them.",
    items: ["₹5,000", "₹3,800", "₹4,600", "₹2,450"],
    why: "The balance isn't stored: start at nothing and apply each event in order. The last one is the balance today.",
  },
  {
    id: "es-snapshot-load",
    lesson: "ms-event-sourcing",
    step: "snapshots",
    level: 2,
    type: "number",
    prompt: "Applying one event takes 0.02 ms. An account has 30,000 events, with a snapshot saved every 500 events. As new events keep arriving, what's the longest a load can take?",
    answer: 10,
    unit: "ms",
    trap: 600,
    why: "A load starts from the newest snapshot and replays at most the 500 events after it: 500 × 0.02 = 10 ms. Replaying all 30,000 would take 600 ms.",
    model: { inputs: { mode: 3, eventCount: 30000, snapshotEvery: 500 }, output: "snapLoadMs" },
  },
  {
    id: "es-correction",
    lesson: "ms-event-sourcing",
    step: "corrections",
    level: 2,
    type: "choice",
    prompt: "A ₹800 deposit should have been ₹80. How is it put right?",
    options: ["Append a DepositCorrected event of −₹720", "Edit the old event so it says ₹80", "Delete the event and add a new ₹80 one"],
    answer: 0,
    why: "Events are only appended, never changed. The balance becomes ₹1,730, and the history shows both the mistake and the fix.",
  },
];
