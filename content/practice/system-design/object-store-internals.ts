import type { Question } from "@tintelix/schema";

export const objectStoreInternalsQuestions: Question[] = [
  {
    id: "store-copies-survive",
    lesson: "object-store-internals",
    step: "copies",
    level: 1,
    type: "choice",
    prompt: "Each object is written to three disks in different racks, and a repair service re-copies what a dead disk held. How many disk failures can an object survive before repair catches up?",
    options: ["Two", "Three", "One"],
    answer: 0,
    why: "With three copies, an object is lost only if all three disks die before repair copies it again, so it survives two failures.",
  },
  {
    id: "store-erasure",
    lesson: "object-store-internals",
    step: "erasure",
    level: 2,
    type: "number",
    prompt: "250 PB of objects are each split into 10 data pieces plus 4 parity pieces, any 10 of which rebuild the object. How many PB of disk does that take?",
    answer: 350,
    unit: "PB",
    trap: 750,
    why: "14 pieces for every 10 pieces' worth of data is 1.4 times: 250 × 1.4 = 350 PB. Three copies would take 750 PB and survive fewer failures.",
    model: { inputs: { mode: 4 }, output: "storedPb" },
  },
  {
    id: "store-put",
    lesson: "object-store-internals",
    step: "names",
    level: 2,
    type: "order",
    prompt: "Put what happens to a new object stored with erasure coding in order.",
    items: ["Split it into 10 data pieces and compute 4 parity pieces", "Write each piece to a different disk", "Record where the pieces are in the metadata store", "Confirm the PUT to the caller"],
    why: "Pieces first, then the metadata that points at them, so it never points at missing pieces; the PUT is confirmed only after both, so a confirmed object can always be found and rebuilt.",
  },
];
