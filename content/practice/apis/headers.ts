import type { Question } from "@tintelix/schema";

export const headersQuestions: Question[] = [
  {
    id: "hd-406-or-415",
    lesson: "api-headers",
    step: "say-what-you-send",
    level: 2,
    type: "choice",
    prompt: "A GET for product 3 sends Accept: text/html. What does the shop answer?",
    options: ["406: it can send only JSON", "415: it can't read HTML", "200, with the product as JSON anyway"],
    answer: 0,
    why: "Accept is about the reply. The shop answers in JSON only, so 406. 415 is for a request body it can't read.",
  },
  {
    id: "hd-changed-tag",
    lesson: "api-headers",
    step: "changed-new-tag",
    level: 2,
    type: "order",
    prompt: "Arjun's record changes between two reads. Put the app's requests and the shop's replies in order.",
    items: ["The app reads Arjun and keeps his ETag", "His city is changed with a PATCH", "The app asks again with the old tag in If-None-Match", "The shop answers 200 with the new city and a new ETag"],
    why: "The body changed, so its fingerprint did too: a full 200, and a new tag to keep.",
  },
  {
    id: "hd-host",
    lesson: "api-headers",
    step: "browser-headers",
    level: 2,
    type: "choice",
    prompt: "Why does the sandbox stop you writing your own Host header?",
    options: ["The browser sets it and would drop yours silently", "The shop refuses any request that names a Host", "Host belongs to HTTP/2 only, not to HTTP/1.1"],
    answer: 0,
    why: "Host, Content-Length, Cookie and a few others are the browser's own. A request that set them would quietly lose them.",
  },
];
