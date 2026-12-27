import type { Question } from "@tintelix/schema";

export const restVsGrpcQuestions: Question[] = [
  {
    id: "grpc-h1-connections",
    lesson: "ms-rest-vs-grpc",
    step: "rest",
    level: 2,
    type: "number",
    prompt: "Orders calls Stock 1,200 times a second over HTTP/1.1, which carries one call at a time on each connection. Each call takes 40 ms. How many connections must Orders keep open?",
    answer: 48,
    unit: "connections",
    trap: 30,
    why: "1,200 calls a second × 0.04 s each = 48 calls in flight at any moment, each needing its own connection. Over HTTP/2 they share one.",
    model: { inputs: { mode: 0, callRate: 1200 }, output: "h1Conns" },
  },
  {
    id: "grpc-deadline",
    lesson: "ms-rest-vs-grpc",
    step: "deadlines",
    level: 2,
    type: "choice",
    prompt: "The gateway gives a request 300 ms. Over gRPC, how does Stock, two hops down, know when to stop working on it?",
    options: ["Orders passes the time left in a grpc-timeout header", "Stock sets its own timeout of 1,000 ms for each call", "The gateway calls Stock directly to cancel the call"],
    answer: 0,
    why: "Each service passes on whatever time is left, so Stock knows it has 250 ms and stops then, instead of working on for a gateway that has given up.",
  },
  {
    id: "grpc-sticky-fix",
    lesson: "ms-rest-vs-grpc",
    step: "per-call",
    level: 2,
    type: "tradeoff",
    prompt: "One Orders instance calls three Stock instances over gRPC through a layer 4 load balancer, and Stock 1 gets every call. What's the fix?",
    options: [
      { text: "Balance each call, with a layer 7 proxy or the client", why: "Calls inside the one connection spread across all three instances: about a third each, none idle." },
      { text: "Add a fourth Stock instance to share the load", why: "The connection stays on Stock 1, and the new instance gets nothing until connections reopen." },
      { text: "Go back to REST over HTTP/1.1 between them", why: "Its many connections spread the load, but the deadlines, small messages and compiled contract are gone." },
    ],
    answer: 0,
  },
];
