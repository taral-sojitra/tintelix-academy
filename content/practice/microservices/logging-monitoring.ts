import type { Question } from "@tintelix/schema";

export const loggingMonitoringQuestions: Question[] = [
  {
    id: "log-volume",
    lesson: "ms-logging-monitoring",
    step: "central-logs",
    level: 2,
    type: "number",
    prompt: "2,000,000 requests a day each pass through 5 services, and each service logs 8 lines of about 300 bytes per request. How many GB of logs is that a day?",
    answer: 24,
    unit: "GB",
    trap: 4.8,
    why: "2,000,000 × 5 services × 8 lines × 300 bytes = 24,000,000,000 bytes, 24 GB a day. Log what you'd search for, and keep debug lines off by default.",
    model: { inputs: { mode: 1, linesPerRequest: 8 }, output: "gbPerDay" },
  },
  {
    id: "log-one-search",
    lesson: "ms-logging-monitoring",
    step: "request-id",
    level: 1,
    type: "choice",
    prompt: "How does one search find all the lines for one failed checkout across five services?",
    options: ["Every line carries the id the gateway gave the request", "Every service writes to the same file on one pod", "The log store groups lines that share a timestamp"],
    answer: 0,
    why: "The gateway gives each request an id and sends it on; every service logs it and passes it to the services it calls. One search on that id returns the whole story.",
  },
  {
    id: "log-alert-window",
    lesson: "ms-logging-monitoring",
    step: "alerts",
    level: 2,
    type: "tradeoff",
    prompt: "Payments' errors sometimes cross 2% for a minute or so, and real incidents last much longer. How long must errors stay above 2% before someone is paged?",
    options: [
      { text: "About 5 minutes", why: "The short blips never page anyone, and a real incident pages within 5 minutes of starting." },
      { text: "Any single minute", why: "Every blip pages someone, until people stop trusting the alert." },
      { text: "A full hour", why: "No false pages, but a real incident runs for an hour before anyone hears about it." },
    ],
    answer: 0,
  },
];
