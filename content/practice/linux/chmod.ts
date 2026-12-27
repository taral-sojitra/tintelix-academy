import type { Question } from "@tintelix/schema";

export const chmodQuestions: Question[] = [
  {
    id: "chm-env",
    lesson: "linux-chmod",
    step: "read-mode",
    level: 2,
    type: "tradeoff",
    prompt: ".env holds the database password, and ls -l shows rw-r--r--. What should change?",
    options: [
      { text: "Take read away from group and others: chmod go-r", why: "Then only you may read it, and the file says no itself, whatever the folder above allows." },
      { text: "Leave it: the locked home folder keeps others out", why: "Today, yes; one change to the folder later and the passwords are open. The file should say no itself." },
      { text: "Take run away from everyone: chmod a-x", why: "It has no x to take: read is the switch that lets others see the password." },
    ],
    answer: 0,
  },
  {
    id: "chm-644",
    lesson: "linux-chmod",
    step: "numbers",
    level: 1,
    type: "choice",
    prompt: "Which switches does chmod 644 set on a file?",
    options: ["rw-r--r--", "rwxr--r--", "rw-rw-r--"],
    answer: 0,
    why: "6 is 4 + 2, read and write, for the owner; 4 is read alone, for the group and for others. rwxr--r-- would be 744, and rw-rw-r-- 664.",
  },
  {
    id: "chm-no-x",
    lesson: "linux-chmod",
    step: "folder-x",
    level: 2,
    type: "choice",
    prompt: "dev runs chmod -x on ~/shop/data, a folder dev owns. What happens to cd ~/shop/data?",
    options: ["Permission denied, even for dev", "It works: dev owns the folder", "It works, but ls shows nothing"],
    answer: 0,
    why: "On a folder, x is what lets you go in. With every x gone, not even the owner can cd in or open the files inside.",
  },
];
