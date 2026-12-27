import type { Question } from "@tintelix/schema";

export const messageQueueDesignQuestions: Question[] = [
  {
    id: "log-key-order",
    lesson: "message-queue-design",
    step: "log",
    level: 2,
    type: "choice",
    prompt: "A topic is a log split into 400 partitions, and producers pick the partition by hashing the order ID. What order does that guarantee?",
    options: ["One order's events stay in order; across partitions there is none", "Every message in the whole topic is read in exactly the order it was written", "Messages are read in the order the consumers happen to start"],
    answer: 0,
    why: "All of one order's events hash to the same partition, which is only ever appended to, so they stay in order. Different partitions run side by side with no order between them.",
  },
  {
    id: "log-retained",
    lesson: "message-queue-design",
    step: "copies",
    level: 2,
    type: "number",
    prompt: "2 GB of messages arrive every second, every record is kept for 7 days, and each partition is copied to 3 brokers. How many PB do the brokers keep?",
    answer: 3.6,
    unit: "PB",
    trap: 1.2,
    why: "2 GB × 86,400 s × 7 days ≈ 1.2 PB of records, and 3 copies make about 3.6 PB.",
    model: { inputs: { mode: 4 }, output: "retainedPb" },
  },
  {
    id: "log-commit",
    lesson: "message-queue-design",
    step: "groups",
    level: 3,
    type: "tradeoff",
    prompt: "A consumer processes a record and commits its offset. Should it commit before processing or after?",
    options: [
      { text: "After, and make the handler idempotent", why: "A crash between the two means the record is processed again on restart, which an idempotent handler shrugs off." },
      { text: "Before, so a crash can never cause a record to be processed twice", why: "A crash between committing and processing loses the record: it's marked done but never handled." },
      { text: "Never commit: reread every partition from the start after any restart", why: "Every restart would reprocess up to 7 days of records." },
    ],
    answer: 0,
  },
];
