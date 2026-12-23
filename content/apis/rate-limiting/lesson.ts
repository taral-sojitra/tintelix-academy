import type { ApiLesson } from "@tintelix/schema";

const KEY = "tx_live_9f2c4e7a1b";
const TEST_KEY = "tx_test_5d81c3";
const get = (path: string, key = KEY) => `GET ${path}\nX-API-Key: ${key}`;
const join = (...parts: string[]) => parts.join("\n\n###\n");
const times = (n: number, part: string) => Array.from({ length: n }, () => part);
/** A request after the shop's clock moves on: the ### line carries the wait. */
const after = (wait: string, part: string) => `\n\n### wait ${wait}\n${part}`;

/** Lesson 16: over the limit the API answers 429 with Retry-After, and a well-behaved client waits (HLD's APIs plan). */
export const rateLimitingLesson: ApiLesson = {
  id: "api-rate-limiting",
  home: "apis",
  slug: "rate-limiting",
  topic: "Rate limiting",
  title: "Slow down: 429 and Retry-After",
  promise: "Read the headers that say how fast a client may go, recognise a 429, and wait as long as Retry-After says before trying again.",
  minutes: 12,
  level: 2,
  buildsOn: ["api-status-codes", "api-api-keys", "rate-limiting"],
  shop: { apiKeys: true, rateLimit: true },
  walk: [
    {
      id: "why-limits",
      tag: "concept",
      title: "Every client gets a speed limit",
      body: "One client sending requests in a tight loop can slow the API down for everyone. So APIs cap how fast each client may go. This shop allows **5 requests every 10 seconds** per API key, and the requests here carry the storefront server's key from the API keys lesson.",
      summary: "The endpoint list. In this lesson every request carries the storefront's X-API-Key, and each key may make 5 requests every 10 seconds.",
    },
    {
      id: "headers",
      tag: "request",
      title: "Replies say what's left",
      body: "Each reply carries the policy and how much of it is left, in two headers an IETF draft is standardising. `RateLimit-Policy` says 5 requests (`q`) per 10-second window (`w`); `RateLimit` says 4 are still available (`a`), for the next 10 seconds.",
      request: get("/v1/products/3"),
      expect: { status: 200, headers: { "RateLimit-Policy": '"burst";q=5;w=10', RateLimit: '"burst";a=4;w=10' } },
      app: null,
      summary: 'GET /v1/products/3 gets 200 OK with RateLimit-Policy: "burst";q=5;w=10 and RateLimit: "burst";a=4;w=10.',
    },
    {
      id: "too-fast",
      tag: "predict",
      title: "Six requests in a row",
      body: "The storefront sends six requests at once, with no pause between them.",
      request: join(...times(6, get("/v1/products/3"))),
      expect: { status: 429, headers: { "Retry-After": "10", RateLimit: '"burst";a=0;w=10' }, json: [{ pointer: "/detail", equals: "Slow down: this key may make 5 requests every 10 seconds. Try again in 10 seconds." }] },
      app: null,
      predict: {
        ask: "What does the sixth request get?",
        options: ["200", "429", "503"],
        answer: 1,
        of: "status",
        why: "429 Too Many Requests: the key has used its 5 for this window. `Retry-After: 10` says how many seconds to wait. 503 would mean the server itself is overloaded; 429 is about this client.",
      },
      summary: "Six requests: five get 200 OK, counting RateLimit down from a=4 to a=0; the sixth gets 429 Too Many Requests with Retry-After: 10.",
    },
    {
      id: "wait",
      tag: "request",
      title: "Wait, then go on",
      body: "A well-behaved client waits as long as `Retry-After` says. Here a `### wait 10s` line lets time pass before the last request: the sandbox moves its clock on instead of making you sit there. The next window has begun, so the request gets through.",
      request: join(...times(5, get("/v1/products/3"))) + after("10s", get("/v1/products/5")),
      hl: [20],
      expect: { status: 200, headers: { RateLimit: '"burst";a=4;w=10' }, json: [{ pointer: "/name", equals: "USB-C Cable" }] },
      app: null,
      summary: 'Five requests use up the window; after a 10-second wait, GET /v1/products/5 gets 200 OK with RateLimit: "burst";a=4;w=10.',
    },
    {
      id: "quota-not-limit",
      tag: "watch-out",
      title: "A quota isn't a speed limit",
      body: "Kabir's test script key also has a daily quota of 5. Here it waits out the window, but the sixth request still gets **429**, with `Retry-After: 50390`: 14 hours, until midnight UTC. Its `RateLimit` header still says 4 left, because the speed limit isn't what stopped it. Both are 429, so read `Retry-After` before retrying: seconds mean slow down, hours mean come back tomorrow.",
      request: join(...times(5, get("/v1/products/3", TEST_KEY))) + after("10s", get("/v1/products/3", TEST_KEY)),
      expect: { status: 429, headers: { "Retry-After": "50390" }, json: [{ pointer: "/detail", equals: "This key has used all 5 of today's requests. The quota resets at midnight UTC." }] },
      app: null,
      summary: "Five requests with the test script's key, a 10-second wait, then a sixth: 429 Too Many Requests, the daily quota this time, with Retry-After: 50390.",
    },
    {
      id: "per-client",
      tag: "request",
      title: "Each key has its own budget",
      body: "The storefront's key has used its five, but the limit is per key. A request with the test script's key gets through at once, with its own 4 left.",
      request: join(...times(5, get("/v1/products/3")), get("/v1/products/5", TEST_KEY)),
      expect: { status: 200, headers: { RateLimit: '"burst";a=4;w=10' } },
      app: null,
      summary: 'Five requests with the storefront\'s key, then GET /v1/products/5 with the test script\'s key: 200 OK with RateLimit: "burst";a=4;w=10.',
    },
    {
      id: "backoff",
      tag: "concept",
      title: "Back off, don't hammer",
      body: "When a request fails, retrying straight away in a loop makes things worse for everyone. Wait as long as `Retry-After` says. Without one, wait longer each time, say 1, 2, then 4 seconds, plus a random bit so many clients don't all retry at the same moment: **exponential backoff with jitter**.",
      summary: "The endpoint list. Clients honour Retry-After, and otherwise retry after 1, 2, 4 seconds plus a random delay.",
    },
    {
      id: "fewer-requests",
      tag: "pattern",
      title: "Ask for more in one request",
      body: "Six single reads would hit the limit; one list request with `limit=6` brings the same six products and spends one request of the five.",
      request: get("/v1/products?limit=6"),
      expect: { status: 200, items: 6, headers: { RateLimit: '"burst";a=4;w=10' } },
      app: { kind: "cards", url: "shop.tintelix.app/products", title: "Products", fields: { title: "name", meta: "category", amount: "price" } },
      summary: 'GET /v1/products?limit=6 gets products 1 to 6 in one 200 OK, with RateLimit: "burst";a=4;w=10.',
    },
  ],
  syntax: {
    code: `${get("/v1/products/3")}\n\n### wait 10s\n${get("/v1/products/3")}`,
    notes: [
      "429 Too Many Requests means slow down; Retry-After says how many seconds to wait.",
      "`RateLimit-Policy` and `RateLimit` (an IETF draft) say the limit and what's left.",
      "`### wait 10s` moves the sandbox's clock on before the next request.",
    ],
  },
  mistake: "Retrying a 429 straight away, or in a loop. Every retry inside the window is refused too; wait as long as Retry-After says.",
  tasks: [
    {
      id: "wait-long-enough",
      prompt: "Five requests used up the window. This client waits only 5 seconds before the sixth and gets **429** again. Make it wait long enough.",
      starter: join(...times(5, get("/v1/products/7"))) + after("5s", get("/v1/products/7")),
      hint: "Each window lasts 10 seconds, and this one began with the first request.",
      solution: join(...times(5, get("/v1/products/7"))) + after("10s", get("/v1/products/7")),
      verify: get("/v1/keys/current"),
    },
    {
      id: "other-budget",
      prompt: `The storefront's key has made its 5 requests for these 10 seconds. Send the sixth with Kabir's test script key, \`${TEST_KEY}\`, which has its own budget.`,
      starter: join(...times(6, get("/v1/products/12"))),
      hint: "Change the key on the last request only.",
      solution: join(...times(5, get("/v1/products/12")), get("/v1/products/12", TEST_KEY)),
      verify: get("/v1/keys/current", TEST_KEY),
    },
    {
      id: "one-list",
      prompt: "The admin page loads customers 1 to 6 one at a time, and the sixth is refused. Get all six in **one request**.",
      starter: join(...[1, 2, 3, 4, 5, 6].map((id) => get(`/v1/customers/${id}`))),
      hint: "The customers collection takes limit.",
      solution: get("/v1/customers?limit=6"),
    },
  ],
  cheatsheet: [
    { heading: "Over the limit", text: ["429 Too Many Requests, with `Retry-After` in seconds. Wait that long, then retry."] },
    { heading: "Headers", text: ['`RateLimit-Policy: "burst";q=5;w=10` the rule; `RateLimit: "burst";a=4;w=10` what\'s left and for how long (IETF draft).'] },
    { heading: "Habits", text: ["Back off exponentially with jitter. Ask for more per request. A quota is per day; a rate limit is per few seconds."] },
  ],
};
