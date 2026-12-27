import type { Question } from "@tintelix/schema";

export const cpMvRmQuestions: Question[] = [
  {
    id: "cmr-mv-folder",
    lesson: "linux-cp-mv-rm",
    step: "move",
    level: 1,
    type: "choice",
    prompt: "~/shop is a folder. After mv ~/orders-backup.csv ~/shop/, how many copies of the file are there?",
    options: ["One, now inside ~/shop", "Two, one in ~ and one in ~/shop", "One, still in ~, renamed to shop"],
    answer: 0,
    why: "mv copies nothing: when the last name is a folder, the one file moves inside it under the same name.",
  },
  {
    id: "cmr-rename-date",
    lesson: "linux-cp-mv-rm",
    step: "rename",
    level: 2,
    type: "choice",
    prompt: "You rename ~/shop/README.md to ABOUT.md with mv. What happens to its date in ls -l?",
    options: ["It stays as it was", "It changes to now, like a new file", "It's cleared until the file is edited"],
    answer: 0,
    why: "Renaming is a move to a new name in the same folder: the one file keeps its contents, owner and date. A copy made with cp would be dated now.",
  },
  {
    id: "cmr-before-rm",
    lesson: "linux-cp-mv-rm",
    step: "no-undo",
    level: 2,
    type: "tradeoff",
    prompt: "You're about to delete an old export you might still need next month. What should you do first?",
    options: [
      { text: "Copy it somewhere safe, then rm it", why: "rm deletes at once and there's no recycle bin: the copy is the only way back." },
      { text: "Just rm it: the bin keeps it for a while", why: "There's no bin. rm deletes at once, and nothing brings the file back." },
      { text: "rm it, and press Ctrl+Z later if it's needed", why: "Ctrl+Z doesn't bring files back; once rm runs, the file is gone." },
    ],
    answer: 0,
  },
];
