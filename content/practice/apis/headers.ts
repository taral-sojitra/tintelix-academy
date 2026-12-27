import type { Question } from "@tintelix/schema";

export const headersQuestions: Question[] = [
  {
    id: "hd-missing-header",
    lesson: "api-headers",
    step: "say-what-you-send",
    level: 1,
    type: "choice",
    prompt: "A POST with perfectly good JSON gets 415 Unsupported Media Type. Which header is missing?",
    options: ["Content-Type: application/json", "Accept: application/json", "Authorization: Bearer token"],
    answer: 0,
    why: "Content-Type says what the body is. Without it, the shop won't guess at the bytes. Accept is about the reply, not the request.",
  },
  {
    id: "hd-cache-talk",
    lesson: "api-headers",
    step: "not-modified",
    level: 2,
    type: "order",
    prompt: "Put the app's two requests for product 3, and the shop's replies, in order.",
    items: ["The app asks for product 3", "The reply carries ETag: \"b75da9e8\"", "Later, the app asks again with If-None-Match: \"b75da9e8\"", "The shop answers 304 with no body"],
    why: "The tag is a fingerprint of the body. Sent back in If-None-Match, it lets the shop answer 304: nothing changed, use the copy you have.",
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
