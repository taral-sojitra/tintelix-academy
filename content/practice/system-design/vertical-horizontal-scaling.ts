import type { Question } from "@tintelix/schema";

export const verticalHorizontalScalingQuestions: Question[] = [
  {
    id: "scaling-biggest-box",
    lesson: "vertical-horizontal-scaling",
    step: "ceiling",
    level: 1,
    type: "number",
    prompt: "Each core handles about 200 requests a second, and the biggest machine you can buy has 64 cores. Traffic peaks at 20,000 a second. What share of requests can that one machine serve?",
    answer: 64,
    unit: "%",
    trap: 100,
    why: "64 cores × 200 = 12,800 a second, and 12,800 ÷ 20,000 = 64%. Buying the biggest box doesn't mean it's big enough, and there is no bigger one to buy.",
    model: { inputs: { traffic: 20000, cores: 64 }, output: "servedPct" },
  },
  {
    id: "scaling-any-server",
    lesson: "vertical-horizontal-scaling",
    step: "scale-out",
    level: 1,
    type: "choice",
    prompt: "You scale out to 16 servers behind a load balancer. Why must each app server keep no state of its own?",
    options: ["So any server can answer any request", "So each server needs less memory", "So the load balancer can read each request"],
    answer: 0,
    why: "Scaling out only works for work that splits: the balancer may send a user's next request to any of the 16, so nothing that request needs can live on just one of them.",
  },
  {
    id: "scaling-shared-parts",
    lesson: "vertical-horizontal-scaling",
    step: "shared-parts",
    level: 3,
    type: "tradeoff",
    prompt: "16 servers do only 10× the work of one, because 3% of the work waits on a shared database lock and the servers chatter to keep caches in step. Traffic keeps growing. What should you do?",
    options: [
      { text: "Remove the shared part: cache the reads, split the data", why: "The shared part is what bends the curve. Taking it away lets each new server add close to its full share again." },
      { text: "Keep adding servers until traffic is covered", why: "It helps only up to a point: here throughput peaks at 44 servers, and past that every extra server makes the whole fleet slower." },
      { text: "Go back to one bigger machine with as many cores as you can buy", why: "The biggest machine handles 12,800 a second, less than the 16,306 the 16 servers already manage, and it brings back a single point of failure." },
    ],
    answer: 0,
  },
];
