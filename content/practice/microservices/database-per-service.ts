import type { Question } from "@tintelix/schema";

export const databasePerServiceQuestions: Question[] = [
  {
    id: "dbps-rename-incident",
    lesson: "ms-database-per-service",
    step: "rename",
    level: 1,
    type: "order",
    prompt: "Orders and Shipping share one database. Put the rename incident in order.",
    items: ["Orders renames address to delivery_address and deploys", "Shipping's next query fails: the column is gone", "New orders pile up with no shipping labels", "Someone finds the cause and rolls Orders back"],
    why: "Orders tested only Orders. The table was a contract with Shipping that nobody wrote down, so the break showed up in someone else's service.",
  },
  {
    id: "dbps-address-copy",
    lesson: "ms-database-per-service",
    step: "events",
    level: 2,
    type: "tradeoff",
    prompt: "Shipping needs each order's delivery address to print a label, and Orders owns the address. Labels must keep printing even when Orders is down. How should Shipping get it?",
    options: [
      { text: "Keep its own copy, updated by AddressChanged events", why: "Labels print even while Orders is down. The copy lags by a fraction of a second, which is fine for an address." },
      { text: "Read the address column in Orders' database", why: "The next rename in Orders breaks Shipping again: the table becomes a contract nobody wrote down." },
      { text: "Ask Orders' API for the address on every label", why: "Orders can change its tables freely, but whenever Orders is down, Shipping can't print a single label." },
    ],
    answer: 0,
  },
  {
    id: "dbps-composition",
    lesson: "ms-database-per-service",
    step: "queries",
    level: 2,
    type: "choice",
    prompt: "The support screen asks Orders (20 ms) and Shipping (30 ms) at the same time. How long does it wait?",
    options: ["30 ms, the slower answer", "50 ms, both times added", "8 ms, like the old join"],
    answer: 0,
    why: "Both requests are in flight together, so the screen waits for the slower one. Asked one after the other, it would take 50 ms.",
  },
];
