import type { Question } from "@tintelix/schema";

export const signalsQuestions: Question[] = [
  {
    id: "sig-stop-order",
    lesson: "linux-signals",
    step: "by-name",
    level: 2,
    type: "order",
    prompt: "Put the careful way to stop a runaway process in order.",
    items: ["Send TERM with kill and its PID", "Wait a few seconds for it to tidy up and exit", "Check whether it's still running", "Only if it is, send KILL with kill -9"],
    why: "TERM gives the program its chance to save and remove its lock files. KILL can't be caught, so it's the last resort.",
  },
  {
    id: "sig-not-yours",
    lesson: "linux-signals",
    step: "not-yours",
    level: 2,
    type: "choice",
    prompt: "As dev, kill 812 is refused: 812 is the shop's API, run by www-data. What gets a signal through?",
    options: ["sudo kill 812", "kill -9 812", "kill -HUP 812"],
    answer: 0,
    why: "Only a process's owner or root may signal it, whichever signal it is. sudo sends it as root.",
  },
  {
    id: "sig-reload",
    lesson: "linux-signals",
    step: "sudo-kill",
    level: 2,
    type: "tradeoff",
    prompt: "nginx must pick up changed settings while customers keep browsing. What do you send its master, PID 701?",
    options: [
      { text: "HUP, with sudo kill -HUP 701", why: "nginx rereads its settings, starts new workers and retires the old ones, without dropping a request." },
      { text: "TERM, then start nginx again", why: "It stops properly, but requests fail until it's running again." },
      { text: "KILL, which is quickest", why: "nginx gets no chance to tidy up, and requests fail while it's gone." },
    ],
    answer: 0,
  },
];
