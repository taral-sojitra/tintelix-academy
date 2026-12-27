import type { Question } from "@tintelix/schema";

export const uniqueIdsQuestions: Question[] = [
  {
    id: "ids-uuid-cost",
    lesson: "unique-ids",
    step: "uuids",
    level: 2,
    type: "choice",
    prompt: "Each server makes its own random 128-bit UUIDs, asking no one. What does that cost?",
    options: ["Twice a BIGINT in every row and index, and no order by time", "A round trip to a shared counter for every new ID it makes", "A real chance that two of the servers make the same ID"],
    answer: 0,
    why: "122 random bits make a clash so unlikely it's ignored. The costs are size and order: new rows land all over the index, which slows inserts, and sorting by ID says nothing about time.",
  },
  {
    id: "ids-per-server",
    lesson: "unique-ids",
    step: "time-machine-seq",
    level: 2,
    type: "number",
    prompt: "A 64-bit ID holds a millisecond timestamp, a machine number, and a 12-bit sequence for IDs made in the same millisecond. How many IDs a second can one server make?",
    answer: 4096000,
    unit: "a second",
    trap: 4096,
    why: "12 bits give 4,096 IDs per millisecond, and a second has 1,000 of them: 4,096,000 a second, 2,048 times the 2,000 a server needs.",
    model: { inputs: { mode: 3 }, output: "perMachineRate" },
  },
  {
    id: "ids-clock-back",
    lesson: "unique-ids",
    step: "weak-spots",
    level: 3,
    type: "tradeoff",
    prompt: "NTP steps a server's clock back 5 ms, so it now reads earlier than the last ID it made. What should its ID maker do?",
    options: [
      { text: "Wait until the clock passes its last ID's time again", why: "About 10 IDs per server are held back for 5 ms, and none repeat." },
      { text: "Carry on making IDs with the earlier time", why: "It could make an ID it already made: same millisecond, same machine number, same sequence." },
      { text: "Switch to random UUIDs until the clock has caught up", why: "128 bits don't fit the 64-bit column, and those IDs lose their order by time." },
    ],
    answer: 0,
  },
];
