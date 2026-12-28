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
      { text: "Take read away from group and others", why: "Then only you may read it, and the file says no itself, whatever the folder above allows." },
      { text: "Leave it: the locked home folder keeps others out", why: "Today, yes; one change to the folder later and the passwords are open. The file should say no itself." },
      { text: "Take run away from everyone", why: "It has no x to take: read is the switch that lets others see the password." },
    ],
    answer: 0,
  },
  {
    id: "chm-754",
    lesson: "linux-chmod",
    step: "numbers",
    level: 1,
    type: "choice",
    prompt: "Which switches does chmod 754 set on a file?",
    options: ["rwxr-xr--", "rwxrw-r--", "rwxr--r-x"],
    answer: 0,
    why: "7 is 4 + 2 + 1, rwx, for the owner; 5 is 4 + 1, r-x, for the group; 4 is r--, read alone, for others. rwxrw-r-- would be 764, and rwxr--r-x 745.",
  },
  {
    id: "chm-no-x",
    lesson: "linux-chmod",
    step: "folder-x",
    level: 2,
    type: "choice",
    prompt: "A folder of yours is drw-r--r--. Can you open a file inside it?",
    options: ["No: without x you can't reach inside", "Yes: r on a folder lets you read its files", "Yes: you own the folder"],
    answer: 0,
    why: "On a folder, r only lists the names; x is what lets you go in and reach the files. Without it, even the owner is refused.",
  },
];
