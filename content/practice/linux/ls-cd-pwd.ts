import type { Question } from "@tintelix/schema";

export const lsCdPwdQuestions: Question[] = [
  {
    id: "lcp-hidden",
    lesson: "linux-ls-cd-pwd",
    step: "hidden",
    level: 1,
    type: "choice",
    prompt: "Your home folder holds shop, .bashrc, .profile and .ssh. Which will plain ls list?",
    options: ["Only shop", "All four of them", "Only .bashrc, .profile and .ssh"],
    answer: 0,
    why: "Plain ls skips every name that starts with a dot. ls -a shows them all, with . and .. as well.",
  },
  {
    id: "lcp-columns",
    lesson: "linux-ls-cd-pwd",
    step: "long",
    level: 2,
    type: "order",
    prompt: "Put these columns of ls -l in order, left to right.",
    items: ["Type and permissions", "Owner", "Size in bytes", "Last changed", "Name"],
    why: "Each line reads type and permissions, a link count, owner, group, size, the time it last changed, then the name.",
  },
  {
    id: "lcp-wrong-case",
    lesson: "linux-ls-cd-pwd",
    step: "case",
    level: 1,
    type: "tradeoff",
    prompt: "ls lists a folder called data, but a script's cd Data fails. What's the fix?",
    options: [
      { text: "Write the name as ls prints it: data", why: "Linux names are case-sensitive: Data and data are two different names, and only data exists." },
      { text: "Run the script as root, who can see every folder", why: "Root sees the same names, and Data still isn't there. It's the spelling, not a permission." },
      { text: "Make a second folder named Data for the script", why: "The cd would work, into an empty folder; the files the script wants are still in data." },
    ],
    answer: 0,
  },
];
