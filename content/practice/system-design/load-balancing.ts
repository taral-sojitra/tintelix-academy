import type { Question } from "@tintelix/schema";

export const loadBalancingQuestions: Question[] = [
  {
    id: "balancing-one-server",
    lesson: "load-balancing",
    step: "one-server",
    level: 2,
    type: "number",
    prompt: "150 requests a second all land on one server. 98% are lookups that take 10 ms and 2% are reports that take 200 ms. What percentage of one server's time does that need?",
    answer: 207,
    unit: "%",
    trap: 150,
    why: "The average request takes 0.98 × 10 + 0.02 × 200 = 13.8 ms, and 150 × 13.8 ms = 2,070 ms of work every second: 207% of one server. The rare reports, just 2% of requests, make up almost 30% of it.",
    model: { inputs: { policy: 0 }, output: "serverLoadPct" },
  },
  {
    id: "balancing-round-robin",
    lesson: "load-balancing",
    step: "round-robin",
    level: 1,
    type: "choice",
    prompt: "Round robin spreads requests evenly over three servers, each 69% busy, yet lookups take 82 ms on average when they need only 10 ms of work. Why?",
    options: ["It counts requests, not work, so lookups wait behind reports", "The balancer itself adds about 70 ms to each request", "It sends most requests to the first server"],
    answer: 0,
    why: "Round robin takes turns without looking at how busy each server is. A quick lookup that lands behind a slow report waits for it, even when another server is idle.",
  },
  {
    id: "balancing-layer-7-steps",
    lesson: "load-balancing",
    step: "what-each-reads",
    level: 2,
    type: "order",
    prompt: "Put what a layer 7 load balancer does with a new HTTPS request in order.",
    items: ["Finish the TCP and TLS handshakes with the client", "Read the HTTP request", "Pick a server by path, header or cookie", "Send the request on over its own connection to that server"],
    why: "A layer 7 balancer ends the client's connection itself, which is why it holds the site's certificate. Only then can it read the request and route by what it says, over a second connection of its own.",
  },
];
