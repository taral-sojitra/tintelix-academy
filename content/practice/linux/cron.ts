import type { Question } from "@tintelix/schema";

export const cronQuestions: Question[] = [
  {
    id: "cron-fields",
    lesson: "linux-cron",
    step: "five-fields",
    level: 1,
    type: "choice",
    prompt: "Which cron schedule runs a job at 6:45 every morning?",
    options: ["45 6 * * *", "6 45 * * *", "45 18 * * *"],
    answer: 0,
    why: "Minute comes first, then hour, on a 24-hour clock: 45 6 is 6:45 in the morning. 6 45 asks for hour 45, which doesn't exist, and 45 18 is 6:45 in the evening.",
  },
  {
    id: "cron-silent-order",
    lesson: "linux-cron",
    step: "silent-failure",
    level: 2,
    type: "order",
    prompt: "Put what happened to the shop's backup on the first night in order.",
    items: ["At 2:00, cron runs backup.sh as root", "/bin/sh refuses to run it: Permission denied", "With no mail server, cron throws that error away", "In the morning, /var/backups is empty"],
    why: "The job ran and failed, but its error went nowhere, so nothing complained. Only looking for the backup shows it's missing.",
  },
  {
    id: "cron-add-job",
    lesson: "linux-cron",
    step: "install",
    level: 2,
    type: "tradeoff",
    prompt: "Your crontab already has two jobs, and you want to add a third. Which way keeps all three?",
    options: [
      { text: "crontab -e, and add the line", why: "You edit the crontab you have, so the two jobs stay and the new one joins them." },
      { text: "echo the new line | crontab -", why: "crontab - installs only what it reads, replacing your whole crontab: the two jobs are gone." },
      { text: "Put the line in a file in /etc/cron.d", why: "Lines there need a sixth field, the user, and they're system jobs, not your crontab." },
    ],
    answer: 0,
  },
];
