import type { Question } from "@tintelix/schema";

export const cdnQuestions: Question[] = [
  {
    id: "cdn-round-trips",
    lesson: "cdn",
    step: "far-away",
    level: 1,
    type: "number",
    prompt: "A shopper in Mumbai loads a page from servers in Virginia. One round trip takes about 192 ms, and a page needs 4: connect, secure the connection, fetch the page, then fetch its images and scripts. About how long does the page take?",
    answer: 787,
    unit: "ms",
    trap: 192,
    why: "4 × 192 ms ≈ 770 ms, close to 787 ms with the server's own time. A faster server barely helps: the time goes into the trips, not the work.",
    model: { inputs: { edge: 0 }, output: "pageMs" },
  },
  {
    id: "cdn-old-price",
    lesson: "cdn",
    step: "old-price",
    level: 2,
    type: "choice",
    prompt: "Mid-sale, the shop drops a price from ₹999 to ₹799. The origin in Virginia shows ₹799 at once, but shoppers in Mumbai still see ₹999. Why?",
    options: ["Mumbai's edge copy is good for up to 60 minutes, and nothing told it the page changed", "The origin hasn't saved the new price yet", "Mumbai's edge only fetches pages once a day"],
    answer: 0,
    why: "A cached page is a promise that it stays true for a while. Until the edge's copy expires, it keeps serving the old price.",
  },
  {
    id: "cdn-purge",
    lesson: "cdn",
    step: "purge",
    level: 2,
    type: "tradeoff",
    prompt: "Prices change during the sale and must show quickly, but the Mumbai edge should still carry most of the traffic. What do you do?",
    options: [
      { text: "Purge a page when its price changes, and keep page lifetimes short in case a purge is missed", why: "The change shows within about a second, and most reads still stay in Mumbai, because a busy page is asked for many times before its copy expires." },
      { text: "Stop caching product pages at the edge", why: "Every page goes back to about 787 ms, and the origin answers all 6,000 requests a second itself." },
      { text: "Keep the 1-hour lifetime and wait", why: "Shoppers in Mumbai could see the old price for up to an hour after every change." },
    ],
    answer: 0,
  },
];
