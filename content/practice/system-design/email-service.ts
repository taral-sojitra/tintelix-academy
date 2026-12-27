import type { Question } from "@tintelix/schema";

export const emailServiceQuestions: Question[] = [
  {
    id: "email-shard",
    lesson: "email-service",
    step: "shard",
    level: 2,
    type: "tradeoff",
    prompt: "A billion mailboxes take 1.4 million new messages a second at peak, and keep everything. How should the data be split?",
    options: [
      { text: "Shard whole mailboxes by user, with attachments in object storage by hash", why: "Everything a person touches is in one shard, storage sets the shard count, and a file sent to many people is stored once." },
      { text: "Shard by the date each message arrived, so old mail moves to cheap shards", why: "Every new message lands on today's shard, and showing one inbox has to ask every shard." },
      { text: "Keep one database, and add read replicas as people read more mail", why: "Replicas add reads, not 1.4 million writes a second or nearly 3,000 PB a year." },
    ],
    answer: 0,
  },
  {
    id: "email-search",
    lesson: "email-service",
    step: "search",
    level: 1,
    type: "choice",
    prompt: "Why give each mailbox its own small search index?",
    options: ["People search only their own mail, so one search reads one small index", "One shared index couldn't hold the text of a billion people's mail", "A small index never needs updating when new mail arrives"],
    answer: 0,
    why: "Kept next to the mailbox's shard, a search reads one index, never the whole service. New mail is indexed from a queue after delivery, so a slow indexer never delays mail.",
  },
  {
    id: "email-bounces",
    lesson: "email-service",
    step: "send",
    level: 2,
    type: "number",
    prompt: "A campaign goes to 500,000 old addresses, and 6% of them no longer exist. How many hard bounces come back?",
    answer: 30000,
    unit: "bounces",
    trap: 3000,
    why: "6% of 500,000 is 30,000 hard bounces in about an hour: enough to get the domain throttled. Suppress every hard-bounced address for good.",
    model: { inputs: { mode: 5 }, output: "hardBounces" },
  },
];
