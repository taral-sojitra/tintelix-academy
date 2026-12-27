import type { Question } from "@tintelix/schema";

export const tcpIpModelQuestions: Question[] = [
  {
    id: "tcpip-tls-layer",
    lesson: "net-tcp-ip-model",
    step: "what-merges",
    level: 1,
    type: "choice",
    prompt: "In the four-layer TCP/IP model, which layer does TLS, the encryption behind HTTPS, belong to?",
    options: ["Application", "Transport", "Internet"],
    answer: 0,
    why: "TCP/IP's Application layer does the work of OSI's 7, 6 and 5, and TLS does layer 6's job, so it lives in Application with HTTP and DNS.",
  },
  {
    id: "tcpip-router-changes",
    lesson: "net-tcp-ip-model",
    step: "through-a-router",
    level: 2,
    type: "choice",
    prompt: "A packet passes through a router on the internet. What changes?",
    options: ["The Ethernet header is rewritten and the IP TTL drops by one", "The IP addresses are rewritten for the next network on the way", "TCP's sequence numbers are renumbered for the next hop"],
    answer: 0,
    why: "A router climbs only to its Internet layer. Each link has its own hardware addresses, so Ethernet is rewritten, and TTL goes down by one. IP addresses, TCP and HTTP pass through untouched.",
  },
  {
    id: "tcpip-new-protocol",
    lesson: "net-tcp-ip-model",
    step: "end-to-end",
    level: 3,
    type: "tradeoff",
    prompt: "You've designed a new protocol for how two programs talk. Where should its logic live so people can use it soon?",
    options: [
      { text: "At the two ends, in the programs", why: "Routers work only hop by hop, up to IP, so they carry it without understanding it, even routers built long before it existed." },
      { text: "In every router along the way, so the network can help it", why: "Every router on every path would need upgrading before anyone could use it." },
      { text: "In the network card, as a feature of new hardware", why: "It would wait for new hardware in every device, like a faster Wi-Fi standard does." },
    ],
    answer: 0,
  },
];
