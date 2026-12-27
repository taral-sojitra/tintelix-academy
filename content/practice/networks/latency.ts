import type { Question } from "@tintelix/schema";

export const latencyQuestions: Question[] = [
  {
    id: "lat-light-in-glass",
    lesson: "net-latency",
    step: "distance",
    level: 1,
    type: "number",
    prompt: "A server is 12,000 km away by fibre. Light in glass covers about 200,000 km a second. What's the shortest possible round trip?",
    answer: 120,
    unit: "ms",
    trap: 60,
    why: "12,000 km ÷ 200 km per millisecond = 60 ms each way, 120 ms there and back. No upgrade beats it; only moving the server closer does.",
    model: { inputs: { mode: 1, distanceKm: 12000 }, output: "propRttMs" },
  },
  {
    id: "lat-round-trips",
    lesson: "net-latency",
    step: "round-trips",
    level: 2,
    type: "order",
    prompt: "Put the round trips of a first visit to an HTTPS site in order, up to the first byte of the page.",
    items: ["DNS lookup for the site's address", "TCP handshake", "TLS handshake", "The request and the first byte back"],
    why: "Each needs the one before: no address, no connection; no connection, no keys; no keys, no request. Four round trips: 331 ms on the lesson's Mumbai to London trip.",
  },
  {
    id: "lat-cut-it",
    lesson: "net-latency",
    step: "cut-it",
    level: 2,
    type: "choice",
    prompt: "Users in Mumbai wait about 500 ms for a small page from London, on fast connections. What cuts the wait most?",
    options: ["Serve it from an edge server near Mumbai", "Give the London server twice the bandwidth", "Shrink the page's images to half their size"],
    answer: 0,
    why: "Almost all of the 500 ms is round trips across 7,000 km. An edge server 50 km away loads the page in about 68 ms; a wider pipe or smaller page barely moves it.",
  },
];
