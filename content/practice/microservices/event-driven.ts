import type { Question } from "@tintelix/schema";

export const eventDrivenQuestions: Question[] = [
  {
    id: "ed-thin-or-fat",
    lesson: "ms-event-driven",
    step: "thin-fat",
    level: 2,
    type: "tradeoff",
    prompt: "Five services react to OrderPlaced, and they all need the order's items and delivery address. What should the event carry?",
    options: [
      { text: "The fields readers need: items and address", why: "Nobody calls Orders back. Each field is a promise to readers, so add freely and remove or rename slowly." },
      { text: "Only the order id, so the event stays tiny", why: "Every subscriber calls Orders back for the details: Orders is in the path of every reaction again." },
      { text: "Every column of the order's database row", why: "Internal columns become promises to readers you may not know, so Orders can't change its own table without breaking them." },
    ],
    answer: 0,
  },
  {
    id: "ed-duplicates-day",
    lesson: "ms-event-driven",
    step: "duplicates",
    level: 2,
    type: "number",
    prompt: "Orders publishes 60 events a minute, and 0.5% of them are delivered twice. How many duplicate events arrive each day?",
    answer: 432,
    unit: "events",
    trap: 4320,
    why: "60 a minute × 1,440 minutes = 86,400 events a day, and 0.5% of those is 432. Redelivery is what makes delivery reliable, so readers must cope.",
    model: { inputs: { mode: 4, ordersPerMin: 60, dupPct: 0.5 }, output: "dupPerDay" },
  },
  {
    id: "ed-idempotent-email",
    lesson: "ms-event-driven",
    step: "idempotent",
    level: 2,
    type: "choice",
    prompt: "How does Email avoid sending a second receipt when the same OrderPlaced event arrives twice?",
    options: ["It records each eventId it handles and skips repeats", "It asks the broker to turn redelivery off for it", "It waits a minute before sending any receipt"],
    answer: 0,
    why: "Every event carries a unique id. Email skips ids it has seen and passes the id to the email provider as an idempotency key, so a resend after a crash is dropped too.",
  },
];
