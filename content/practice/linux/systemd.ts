import type { Question } from "@tintelix/schema";

export const systemdQuestions: Question[] = [
  {
    id: "sd-run-as",
    lesson: "linux-systemd",
    step: "unit-file",
    level: 2,
    type: "tradeoff",
    prompt: "Which user should the shop's API service run as?",
    options: [
      { text: "As www-data, with User=www-data", why: "A bug or break-in in the API can only touch what www-data may, not the whole server." },
      { text: "As root, so it never hits Permission denied", why: "Root may do anything, so any bug or break-in in the API gets the whole server." },
      { text: "As dev, so you can read everything it writes", why: "Every bug in the API would then come with dev's files, keys and sudo." },
    ],
    answer: 0,
  },
  {
    id: "sd-clean-exit",
    lesson: "linux-systemd",
    step: "clean-exit",
    level: 2,
    type: "choice",
    prompt: "shop-api has Restart=on-failure. You send its main process TERM with sudo kill 812, and node exits. What does systemd do?",
    options: ["Nothing: a clean exit isn't a failure", "Starts it again after RestartSec, 2 seconds", "Marks it failed and starts it at once"],
    answer: 0,
    why: "Exiting on TERM is a clean stop, so on-failure doesn't apply: Deactivated successfully, and it stays down until someone starts it.",
  },
  {
    id: "sd-enable",
    lesson: "linux-systemd",
    step: "boot",
    level: 1,
    type: "choice",
    prompt: "shop-api is stopped and disabled. You run sudo systemctl enable shop-api. Is it running now?",
    options: ["No: it starts at the next boot", "Yes, enable starts it right away", "Yes, but only until you log out"],
    answer: 0,
    why: "enable only adds the link that starts it at boot. start runs it now, and enable --now does both.",
  },
];
