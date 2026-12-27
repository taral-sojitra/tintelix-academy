import type { Question } from "@tintelix/schema";

export const bloomFiltersQuestions: Question[] = [
  {
    id: "bloom-all-bits-set",
    lesson: "bloom-filters",
    step: "bit-array",
    level: 1,
    type: "choice",
    prompt: "A Bloom filter checks a key and finds every one of its bits set to 1. What does that tell you?",
    options: ["The key is maybe there: check the disk to be sure", "The key is definitely there: read it straight from the disk", "The key is definitely not there: skip the disk"],
    answer: 0,
    why: "Other keys may have set those same bits, so all ones only means maybe. Only a 0 is certain: then the key was never stored.",
  },
  {
    id: "bloom-disk-reads",
    lesson: "bloom-filters",
    step: "sizing",
    level: 2,
    type: "number",
    prompt: "An API gets 10,000 lookups a second, 8,000 of them for keys that don't exist. A Bloom filter wrongly says maybe for 0.82% of missing keys. How many disk reads a second are left?",
    answer: 2066,
    unit: "a second",
    trap: 8000,
    why: "The 2,000 real keys still read the disk, plus the false maybes: 0.0082 × 8,000 ≈ 66. That's about 2,066 a second instead of 10,000.",
    model: { inputs: { filter: 1 }, output: "diskReads" },
  },
  {
    id: "bloom-outgrown",
    lesson: "bloom-filters",
    step: "outgrown",
    level: 2,
    type: "tradeoff",
    prompt: "A Bloom filter sized for 100 million keys now holds 200 million. False maybes have climbed to 14%, and disk reads are creeping up. What should you do?",
    options: [
      { text: "Rebuild it bigger, sized for the data you'll have", why: "Back at 10 bits a key, false maybes fall under 1% again. Size it ahead of growth so it doesn't fall behind." },
      { text: "Leave it: a false maybe only costs a disk read", why: "Each one does, but there are more every day as the table grows: about 3,100 reads a second instead of 2,066, and rising." },
      { text: "Treat a maybe as a yes and skip the disk", why: "14% of missing keys now get a false maybe. Never let a bare maybe stand in for a real check." },
    ],
    answer: 0,
  },
];
