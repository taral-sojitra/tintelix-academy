import type { Question } from "@tintelix/schema";

export const pipesQuestions: Question[] = [
  {
    id: "pipe-count",
    lesson: "linux-pipes",
    step: "count-posts",
    level: 2,
    type: "number",
    prompt: "The access log has 48 lines, and grep -c POST on it prints 10. What does grep POST /var/log/shop/access.log | wc -l print?",
    answer: 10,
    unit: "lines",
    trap: 48,
    why: "grep passes on only the 10 POST lines, and wc -l counts the lines it's given. It never sees the log's other 38.",
  },
  {
    id: "pipe-discard",
    lesson: "linux-pipes",
    step: "discard",
    level: 2,
    type: "choice",
    prompt: "find / -name '*.log' prints the two logs and some lines of Permission denied. What keeps just the logs on screen?",
    options: ["2>/dev/null after the command", "> /dev/null after the command", "| sort after the command"],
    answer: 0,
    why: "2> sends only standard error, the complaints, to /dev/null, which swallows them. > /dev/null would throw away the answers and leave the errors.",
  },
  {
    id: "pipe-same-file",
    lesson: "linux-pipes",
    step: "same-file",
    level: 2,
    type: "tradeoff",
    prompt: "You want products.csv sorted, kept under the same name. Which command?",
    options: [
      { text: "sort -o products.csv products.csv", why: "sort reads the whole file before it writes, so every row is kept, in order." },
      { text: "sort products.csv > products.csv", why: "The shell empties the file before sort starts, so sort reads nothing and all 516 bytes are gone." },
      { text: "sort products.csv >> products.csv", why: "The rows stay and a sorted copy is added after them, so every row is there twice." },
    ],
    answer: 0,
  },
];
