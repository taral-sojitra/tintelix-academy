import type { Question } from "@tintelix/schema";

export const apiKeysQuestions: Question[] = [
  {
    id: "key-not-in-url",
    lesson: "api-api-keys",
    step: "key-in-url",
    level: 1,
    type: "choice",
    prompt: "Why does the shop refuse a correct key sent as ?api_key=… in the URL?",
    options: ["URLs are saved in logs and browser history", "A query string can't hold a key's characters", "Keys only work on requests that have a body"],
    answer: 0,
    why: "HTTP would carry it fine, but URLs end up in server and proxy logs, monitoring tools and history. A header doesn't.",
  },
  {
    id: "key-rotation",
    lesson: "api-api-keys",
    step: "second-key",
    level: 2,
    type: "order",
    prompt: "A key has leaked. Put its replacement in order, so the app never stops working.",
    items: ["Make a new key with POST /v1/keys", "Copy it from the reply, which shows it whole once", "Run the server with the new key", "Revoke the old key with DELETE /v1/keys/{id}"],
    why: "Both keys work until the server uses the new one, so there's no gap. Revoking first would cut the app off.",
  },
  {
    id: "key-in-phone-app",
    lesson: "api-api-keys",
    step: "keep-it-secret",
    level: 2,
    type: "tradeoff",
    prompt: "The shop's Android app needs to read Kabir's own orders. How should it prove it may?",
    options: [
      { text: "Sign Kabir in with OAuth and send his token", why: "The token acts for Kabir, and no secret ships inside the app." },
      { text: "Ship the storefront's API key inside the app", why: "Anyone can dig a key out of an installed app and call as the storefront. And a key names an app, not Kabir." },
      { text: "Send Kabir's password with every request", why: "The app would hold his password and send it everywhere: OAuth exists so it never has to." },
    ],
    answer: 0,
  },
];
