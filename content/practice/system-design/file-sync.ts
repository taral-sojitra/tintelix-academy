import type { Question } from "@tintelix/schema";

export const fileSyncQuestions: Question[] = [
  {
    id: "sync-whole-files",
    lesson: "file-sync",
    step: "it-breaks",
    level: 1,
    type: "number",
    prompt: "At peak, 41,667 saves a second each upload a whole 20 MB file. How many GB a second is that?",
    answer: 833,
    unit: "GB a second",
    trap: 20,
    why: "41,667 × 20 MB ≈ 833,000 MB, about 833 GB a second, almost all of it bytes that didn't change.",
    model: { inputs: { mode: 2 }, output: "wholeGBs" },
  },
  {
    id: "sync-content-chunks",
    lesson: "file-sync",
    step: "by-content",
    level: 3,
    type: "choice",
    prompt: "Why cut files into chunks wherever a rolling hash hits a pattern, rather than every 4 MB?",
    options: ["After an insert, the cuts fall back into place, so only about 2 chunks change", "Chunks cut at fixed offsets can't be named by their hash", "A rolling hash also compresses the chunks it finds, saving space"],
    answer: 0,
    why: "Cut at fixed offsets, bytes inserted halfway through shift every later boundary, so the rest of the file looks new. Cuts that follow the content line up again just after the change.",
  },
  {
    id: "sync-offline-clash",
    lesson: "file-sync",
    step: "offline",
    level: 2,
    type: "tradeoff",
    prompt: "A spreadsheet was edited on a phone during a flight and on a laptop too. The phone's commit comes back 409: its starting version is out of date. What should happen?",
    options: [
      { text: "Keep both: save the phone's edit as a conflicted copy", why: "Neither edit is lost, and the one person who knows which changes matter decides." },
      { text: "Let whichever upload lands last replace the other one", why: "One person's edits disappear without anyone noticing." },
      { text: "Merge the two versions automatically, line by line, on the server", why: "Most synced files, spreadsheets included, can't be merged safely, and a wrong merge damages both." },
    ],
    answer: 0,
  },
];
