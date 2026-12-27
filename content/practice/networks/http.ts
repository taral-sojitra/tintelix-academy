import type { Question } from "@tintelix/schema";

export const httpQuestions: Question[] = [
  {
    id: "http1-rounds",
    lesson: "net-http",
    step: "http1",
    level: 1,
    type: "number",
    prompt: "After its HTML, a page needs 16 more files. Over HTTP/1.1 a browser opens 6 connections to the site and runs one request at a time on each. How many rounds of requests do the 16 files take?",
    answer: 3,
    unit: "rounds",
    trap: 2,
    why: "6 requests a round: 16 ÷ 6 is 2.7, and the last 4 files still need a round of their own, so 3 rounds, each at least a round trip. HTTP/2 sends all 16 at once on one connection.",
    model: { inputs: { mode: 1, resources: 16 }, output: "h1Rounds" },
  },
  {
    id: "http2-lost-packet",
    lesson: "net-http",
    step: "http2",
    level: 2,
    type: "choice",
    prompt: "HTTP/2 is carrying 30 streams on one TCP connection when one packet is lost. What happens?",
    options: ["Every stream waits until that packet is resent", "Only the stream that packet belonged to waits", "The browser opens 6 new connections to make up"],
    answer: 0,
    why: "All the streams share TCP's one byte sequence, and TCP hands bytes over in order, so one loss stalls them all: head-of-line blocking.",
  },
  {
    id: "http3-phones",
    lesson: "net-http",
    step: "http3",
    level: 2,
    type: "choice",
    prompt: "Why does HTTP/3 help most on phones and lossy Wi-Fi?",
    options: ["A lost packet only holds up its own stream", "Phones ask for fewer files on each page", "UDP packets are smaller, so fewer get lost"],
    answer: 0,
    why: "QUIC keeps each stream's bytes in order on its own, so a loss stalls one stream, not every one. Packets go missing most on phones and Wi-Fi.",
  },
];
