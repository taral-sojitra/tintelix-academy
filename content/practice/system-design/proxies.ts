import type { Question } from "@tintelix/schema";

export const proxiesQuestions: Question[] = [
  {
    id: "proxies-office-update",
    lesson: "proxies",
    step: "forward",
    level: 1,
    type: "number",
    prompt: "500 people in an office each download the same 200 MB update, and there is no proxy. How many GB cross the office's internet link?",
    answer: 100,
    unit: "GB",
    trap: 0.2,
    why: "500 × 200 MB = 100,000 MB, or 100 GB. A forward proxy would fetch it once and hand out copies: 0.2 GB, 99.8% less.",
    model: { inputs: {}, output: "officeGb" },
  },
  {
    id: "proxies-reverse",
    lesson: "proxies",
    step: "reverse",
    level: 1,
    type: "choice",
    prompt: "What does a reverse proxy do?",
    options: ["Answers for the servers: clients see only its address, and TLS ends there", "Answers for the clients: sites see only its address, and it filters what staff can reach", "Speeds up each server's own code"],
    answer: 0,
    why: "A reverse proxy sits in front of the servers and speaks for them, holding the one certificate and routing by path. Hiding and filtering clients is what a forward proxy does.",
  },
  {
    id: "proxies-slow-phones",
    lesson: "proxies",
    step: "buffering",
    level: 2,
    type: "tradeoff",
    prompt: "Each request needs 20 ms of work, but 30% of clients are phones that take a second to receive the reply, and a worker stays busy until the client has all of it. Only 75% of requests get served. What fixes it best?",
    options: [
      { text: "Let the reverse proxy buffer each response", why: "The proxy takes the reply over the local network in 1 ms and feeds the phone itself. A worker is held 21 ms instead of 334, so the same 100 workers could take 4,762 requests a second." },
      { text: "Add 34 more workers", why: "It works until traffic grows: each worker is still held 334 ms on average, almost all of it waiting on slow phones." },
      { text: "Make the 20 ms of work faster", why: "The work isn't the problem: 314 of the 334 ms a worker is held is spent waiting for clients to receive the reply, 300 of it on phones." },
    ],
    answer: 0,
  },
];
