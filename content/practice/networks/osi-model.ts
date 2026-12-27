import type { Question } from "@tintelix/schema";

export const osiModelQuestions: Question[] = [
  {
    id: "osi-layers",
    lesson: "net-osi-model",
    step: "seven-layers",
    level: 1,
    type: "order",
    prompt: "Put the seven OSI layers in order, from the top.",
    items: ["Application", "Presentation", "Session", "Transport", "Network", "Data link", "Physical"],
    why: "From the program down to the bits: All People Seem To Need Data Processing. Each layer uses the one below it and serves the one above.",
  },
  {
    id: "osi-what-l7-reads",
    lesson: "net-osi-model",
    step: "where-protocols-sit",
    level: 2,
    type: "choice",
    prompt: "A \"layer 7 load balancer\" picks a server by reading what?",
    options: ["The HTTP request: its path, headers or cookies", "Only the IP addresses and port numbers it sees", "The Ethernet hardware address of each frame"],
    answer: 0,
    why: "The layer number says what a box reads to decide. HTTP is layer 7; ports are layer 4, IP is layer 3 and Ethernet is layer 2.",
  },
  {
    id: "osi-header-share",
    lesson: "net-osi-model",
    step: "the-cost",
    level: 2,
    type: "number",
    prompt: "A 3,000-byte message travels in segments of at most 1,460 bytes, and every segment carries 58 bytes of headers. What share of all the bytes sent are headers?",
    answer: 5.5,
    unit: "%",
    trap: 1.9,
    why: "3,000 bytes need 3 segments, so 3 × 58 = 174 bytes of headers out of 3,174 sent: about 5.5%. Every segment pays for its headers, not just the first.",
    model: { inputs: { mode: 5 }, output: "overheadPct" },
  },
];
