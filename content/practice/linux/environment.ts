import type { Question } from "@tintelix/schema";

export const environmentQuestions: Question[] = [
  {
    id: "env-path-first",
    lesson: "linux-environment",
    step: "path",
    level: 2,
    type: "choice",
    prompt: "Your PATH starts with /home/dev/bin and has /usr/bin later. You put an executable script called ls in ~/bin, then open a new terminal. What does typing ls run?",
    options: ["Your ~/bin/ls, as ~/bin comes first", "/usr/bin/ls: system programs always win", "Both, one after the other"],
    answer: 0,
    why: "bash looks in PATH's folders left to right and runs the first ls it finds. ~/bin comes first, so your script wins.",
  },
  {
    id: "env-sudo",
    lesson: "linux-environment",
    step: "sudo-env",
    level: 2,
    type: "tradeoff",
    prompt: "You exported SHOP_ENV=staging, but sudo printenv SHOP_ENV prints nothing. How do you get the setting to the command sudo runs?",
    options: [
      { text: "sudo SHOP_ENV=staging printenv SHOP_ENV", why: "On sudo's command line, the setting goes to the command itself, past sudo's clean environment." },
      { text: "export it again, then rerun sudo", why: "sudo starts the command with its own short environment however often you export." },
      { text: "Add the export to your ~/.bashrc", why: "That sets it in your own shells; sudo still gives the command an environment of its own." },
    ],
    answer: 0,
  },
  {
    id: "env-source",
    lesson: "linux-environment",
    step: "bashrc",
    level: 2,
    type: "choice",
    prompt: "setup.sh holds export REPORT_DIR=/opt/reports. You run ./setup.sh, then printenv REPORT_DIR. What prints?",
    options: ["Nothing: the script ran in a child shell", "/opt/reports, as setup.sh exported it", "/opt/reports, but only in new terminals"],
    answer: 0,
    why: "./setup.sh runs in a child bash, and its variables die with it. source ./setup.sh runs it in your own shell, so they stay.",
  },
];
