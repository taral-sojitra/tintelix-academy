import type { Question } from "@tintelix/schema";

export const rateLimitingQuestions: Question[] = [
  {
    id: "limits-flood",
    lesson: "rate-limiting",
    step: "token-bucket",
    level: 2,
    type: "tradeoff",
    prompt: "One client's buggy script sends 2,000 requests a second to an API that can take 1,000, and normal users get only 40% of their requests through. What do you do?",
    options: [
      { text: "Give each client a token bucket, and answer 429 with Retry-After when it's empty", why: "The script gets 10 a second and the other 1,990 are refused, so normal users get all of theirs through again." },
      { text: "Add servers until the API takes 2,500 a second", why: "You pay to serve a bug, and the next script can send more." },
      { text: "Cap the whole API at 1,000 a second", why: "Everyone shares one limit, so the script still crowds out normal users." },
    ],
    answer: 0,
  },
  {
    id: "limits-burst",
    lesson: "rate-limiting",
    step: "bursts",
    level: 2,
    type: "choice",
    prompt: "A token bucket refills at 10 tokens a second and holds up to 50. Opening a page fires 30 requests at once. What happens?",
    options: ["All 30 go through, spending saved-up tokens", "Only 10 go through, and 20 get a 429", "All 30 wait a second and go together"],
    answer: 0,
    why: "The bucket can save up to 50 tokens, so a short burst spends them at once and the bucket refills in about 5 s. A strict 10-a-second limit would let only 10 through and break the page.",
  },
  {
    id: "limits-four-servers",
    lesson: "rate-limiting",
    step: "shared-count",
    level: 2,
    type: "number",
    prompt: "Each client may send 10 requests a second, but the API runs on 4 servers, each keeping its own buckets, and the balancer spreads a flooding client across all 4. How many requests a second does it get through?",
    answer: 40,
    unit: "a second",
    trap: 10,
    why: "Each of the 4 servers lets it through at 10 a second: 40 in all. Keeping the count in one shared place, such as Redis, holds it to 10.",
    model: { inputs: { mode: 2 }, output: "flooderAllowed" },
  },
];
