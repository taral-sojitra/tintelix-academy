import type { Question } from "@tintelix/schema";

export const replicationQuestions: Question[] = [
  {
    id: "replication-writes",
    lesson: "replication",
    step: "read-replicas",
    level: 1,
    type: "choice",
    prompt: "Writes are maxing out the primary. Will adding read replicas help?",
    options: ["No: every write still goes through the one primary", "Yes: each replica takes a share of the writes", "Yes, as long as the replicas copy each write the moment it lands"],
    answer: 0,
    why: "Replicas copy the primary's changes and spread the reads. More replicas add read capacity, never write capacity.",
  },
  {
    id: "replication-read-back",
    lesson: "replication",
    step: "read-your-writes",
    level: 2,
    type: "tradeoff",
    prompt: "A user saves a new address, then the page reads it back from a replica that copies about 90 ms behind. 45% of read-backs show the old address. What fixes it?",
    options: [
      { text: "Send a read that follows the user's own write to the primary", why: "The primary always has the change, so stale read-backs drop to 0%. It takes on 1,000 reads a second and is 40% busy; every other read still goes to a replica." },
      { text: "Add more replicas so reads spread thinner", why: "More copies lag just the same, so read-backs are still stale." },
      { text: "Ask users to refresh the page after saving", why: "They see the old value first and think the save failed. The bug stays." },
    ],
    answer: 0,
  },
  {
    id: "replication-lost-writes",
    lesson: "replication",
    step: "failover",
    level: 2,
    type: "number",
    prompt: "The primary takes 1,000 writes a second, and its replicas copy asynchronously about 90 ms behind. It crashes. About how many writes that users were told succeeded are lost?",
    answer: 90,
    unit: "writes",
    trap: 1000,
    why: "The last 90 ms of changes never reached a replica: 1,000 × 0.09 = 90 writes. Synchronous replication would lose none, at about 62 ms a write instead of 2 ms.",
    model: { inputs: { crash: 1, readBack: 1, replicas: 3 }, output: "lostWrites" },
  },
];
