import type { Question } from "@tintelix/schema";

export const chownQuestions: Question[] = [
  {
    id: "chn-uploads",
    lesson: "linux-chown",
    step: "give-away",
    level: 2,
    type: "order",
    prompt: "Put these steps in order, to set up a folder the API can save photos in.",
    items: ["sudo mkdir /var/www/uploads", "ls -ld shows root owns it, so only root may add files", "sudo chown www-data:www-data /var/www/uploads", "The API, as www-data, saves photos there"],
    why: "What sudo makes, root owns, so the API can't write there yet. Handing the folder to www-data with chown fixes that without opening it to everyone.",
  },
  {
    id: "chn-not-permitted",
    lesson: "linux-chown",
    step: "not-yours",
    level: 1,
    type: "choice",
    prompt: "Without sudo, chown www-data ~/shop/README.md fails, though dev owns the file. Why?",
    options: ["Only root may give a file to another user", "dev must chmod it to 777 before handing it on", "www-data has no home folder to put it in"],
    answer: 0,
    why: "If anyone could give files away, they could slip a file onto someone else's account or dodge a disk quota. So only root may, through sudo.",
  },
  {
    id: "chn-www-colon",
    lesson: "linux-chown",
    step: "whole-tree",
    level: 2,
    type: "choice",
    prompt: "sudo chown -R www-data: /var/www/uploads has nothing after the colon. What group does it set?",
    options: ["www-data's own group, www-data", "No group: it's left empty", "The group it had before, root"],
    answer: 0,
    why: "A user with nothing after the colon means that user's own group. -R does the folder and everything in it.",
  },
];
