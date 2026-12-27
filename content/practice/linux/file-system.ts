import type { Question } from "@tintelix/schema";

export const fileSystemQuestions: Question[] = [
  {
    id: "fs-tool-logs",
    lesson: "linux-file-system",
    step: "programs",
    level: 1,
    type: "tradeoff",
    prompt: "A new tool on the server writes a line to its log for every job it runs. Where should its log files go?",
    options: [
      { text: "/var/log, in a folder of its own", why: "What changes lives under /var and logs under /var/log, the way the shop keeps its own in /var/log/shop." },
      { text: "/etc, beside the server's settings", why: "/etc holds settings: text files that change when someone edits them, not lines added all day." },
      { text: "/usr/bin, next to the tool's program", why: "That's where programs like ls and cat live; log files there would sit among the commands." },
    ],
    answer: 0,
  },
  {
    id: "fs-server-setting",
    lesson: "linux-file-system",
    step: "settings",
    level: 1,
    type: "choice",
    prompt: "How does a Linux server keep a setting for the whole machine, like its name?",
    options: ["As a line in a text file under /etc", "As a program in /usr/bin that prints it", "As a log line written under /var/log"],
    answer: 0,
    why: "/etc holds the machine's settings as plain text: the server's name is one line in /etc/hostname. /usr/bin holds programs, and /var/log what they write as they run.",
  },
  {
    id: "fs-relative-path",
    lesson: "linux-file-system",
    step: "walk-a-path",
    level: 2,
    type: "choice",
    prompt: "You're in your home folder, /home/dev. Which folder does ls var/log look in?",
    options: ["/home/dev/var/log", "/var/log", "/home/var/log"],
    answer: 0,
    why: "A path without a / at the start begins where you are, so var/log means /home/dev/var/log. For the logs, start at the root: /var/log.",
  },
];
