import type { Question } from "@tintelix/schema";

export const packagesQuestions: Question[] = [
  {
    id: "pkg-needs-root",
    lesson: "linux-packages",
    step: "needs-root",
    level: 1,
    type: "choice",
    prompt: "As dev, apt install jq fails: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root? Why?",
    options: ["Installing needs root, and dev isn't", "Another install is running right now", "jq isn't in Ubuntu's repository"],
    answer: 0,
    why: "A package changes files everyone uses, in /usr, so apt needs root; as dev it can't even take the lock. If another install held it, apt would say which process has it.",
  },
  {
    id: "pkg-remove",
    lesson: "linux-packages",
    step: "remove",
    level: 2,
    type: "choice",
    prompt: "apt installed libjq1 and libonig5 along with jq. After sudo apt remove jq, what happens to them?",
    options: ["They stay until apt autoremove", "They go with jq, automatically", "They're kept and marked as manual"],
    answer: 0,
    why: "remove takes only jq, since other programs might use the libraries. apt notes nothing needs them now and suggests autoremove for such leftovers.",
  },
  {
    id: "pkg-update-first",
    lesson: "linux-packages",
    step: "upgrade",
    level: 2,
    type: "tradeoff",
    prompt: "A security fix for curl came out yesterday. This server last ran apt update a month ago. How do you get the fix?",
    options: [
      { text: "apt update, then apt upgrade", why: "update fetches the lists that know about the fix; upgrade then installs it." },
      { text: "apt upgrade on its own, right now", why: "apt only knows the versions from its last update, a month old, so it doesn't know the fix exists." },
      { text: "apt install curl, to get it again", why: "curl is installed already, and with month-old lists apt sees nothing newer to put in." },
    ],
    answer: 0,
  },
];
