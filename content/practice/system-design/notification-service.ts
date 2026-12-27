import type { Question } from "@tintelix/schema";

export const notificationServiceQuestions: Question[] = [
  {
    id: "notify-sms-rate",
    lesson: "notification-service",
    step: "broadcast",
    level: 2,
    type: "number",
    prompt: "An incident notice goes to 15 million users within 5 minutes, and 5% of them get it by SMS. How many SMS a second does that need?",
    answer: 2500,
    unit: "a second",
    trap: 300,
    why: "5% of 15,000,000 is 750,000 SMS, and ÷ 300 s = 2,500 a second. The gateway is contracted for 300, so SMS can't meet the deadline whatever the workers do.",
    model: { inputs: { mode: 2 }, output: "smsNeed" },
  },
  {
    id: "notify-per-channel",
    lesson: "notification-service",
    step: "per-channel",
    level: 2,
    type: "tradeoff",
    prompt: "During a broadcast, pushes and emails wait in one queue behind SMS messages the gateway can't take yet, so the last push goes out after 42 minutes. What fixes it?",
    options: [
      { text: "A queue and workers per channel, each at its provider's pace", why: "Push and email finish in 5 minutes. SMS still lags, but it no longer holds anyone else up." },
      { text: "Add SMS workers so the shared queue drains faster than before", why: "The gateway takes 300 a second whatever you send, so extra workers only collect more refusals." },
      { text: "Drop the SMS messages that won't fit in the 5 minutes", why: "People who chose SMS would never hear about the incident at all." },
    ],
    answer: 0,
  },
  {
    id: "notify-reserve",
    lesson: "notification-service",
    step: "dedup",
    level: 3,
    type: "choice",
    prompt: "Before queuing a send, the router inserts a key of event, user and channel into a table with a unique constraint. Why not check whether it was sent, then insert?",
    options: ["Two passes can both see 'not sent' between the check and the insert", "A read is slower than an insert in most databases, at this volume", "The unique key also records whether the send was delivered"],
    answer: 0,
    why: "Check-then-insert leaves a gap: two passes over the same users, say a replay started while a slow router is still running, can both find nothing and both send. With one atomic insert, the loser drops its copy before it reaches a channel.",
  },
];
