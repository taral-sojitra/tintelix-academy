import type { Question } from "@tintelix/schema";

export const readingFilesQuestions: Question[] = [
  {
    id: "rf-check-columns",
    lesson: "linux-reading-files",
    step: "first-three",
    level: 1,
    type: "choice",
    prompt: "Before working with a big export, you want its column names and its first two rows. Which command?",
    options: ["head -n 3 file", "head -n 2 file", "cat file"],
    answer: 0,
    why: "The column names take line 1, so three lines are the names and two rows. head -n 2 stops after the first row, and cat prints the whole file.",
  },
  {
    id: "rf-flood",
    lesson: "linux-reading-files",
    step: "too-much",
    level: 1,
    type: "choice",
    prompt: "You run cat on the shop's 48-line access log. What's on the screen when it's done?",
    options: ["The last lines; the rest flew past", "The first page, waiting for Space", "The first ten lines, then it stops"],
    answer: 0,
    why: "cat doesn't stop or page: all 48 lines pour out and only the last ones stay in view. less waits for Space; head stops at ten.",
  },
  {
    id: "rf-watch-log",
    lesson: "linux-reading-files",
    step: "follow",
    level: 2,
    type: "tradeoff",
    prompt: "You're testing the shop and want to see each request land in the access log as you make it. Which command?",
    options: [
      { text: "tail -f /var/log/shop/access.log", why: "It prints the last ten lines, then each new line as the shop writes it, until Ctrl+C." },
      { text: "cat /var/log/shop/access.log", why: "cat prints what's there now and stops, so you'd run it again after every request." },
      { text: "less /var/log/shop/access.log", why: "Plain less shows the file as it is when you open it; it doesn't keep printing new lines." },
    ],
    answer: 0,
  },
];
