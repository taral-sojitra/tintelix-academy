import type { Question } from "@tintelix/schema";

export const mkdirTouchQuestions: Question[] = [
  {
    id: "mt-touch-existing",
    lesson: "linux-mkdir-touch",
    step: "touch-existing",
    level: 1,
    type: "choice",
    prompt: "README.md holds 213 bytes. What's in it after touch ~/shop/README.md?",
    options: ["The same 213 bytes, with a new time", "Nothing: touch empties it to 0 bytes", "The 213 bytes and an empty line after"],
    answer: 0,
    why: "On a file that exists, touch leaves what's in it alone and sets its time to now. Only a missing name gets a new, empty file.",
  },
  {
    id: "mt-nightly-folder",
    lesson: "linux-mkdir-touch",
    step: "again",
    level: 2,
    type: "tradeoff",
    prompt: "A script runs every night and must be sure ~/shop/backups exists before writing there. Which line should it use?",
    options: [
      { text: "mkdir -p ~/shop/backups", why: "It makes the folder if it's missing and says nothing if it's there, so night two works like night one." },
      { text: "mkdir ~/shop/backups", why: "Fine the first night; from the second, the folder exists and mkdir fails with File exists." },
      { text: "touch ~/shop/backups", why: "touch makes an empty file, not a folder, so the script can't write files into it." },
    ],
    answer: 0,
  },
  {
    id: "mt-opt-denied",
    lesson: "linux-mkdir-touch",
    step: "not-yours",
    level: 1,
    type: "choice",
    prompt: "As dev, mkdir /opt/shop fails with Permission denied. Why?",
    options: ["/opt belongs to root, and only root may add to it", "There's already a folder called shop in /opt", "mkdir needs -p to make a folder outside your home"],
    answer: 0,
    why: "You can only add to folders you may write. /opt is root's, so it's a permission, not a typo or a missing -p.",
  },
];
