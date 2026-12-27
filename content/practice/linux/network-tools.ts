import type { Question } from "@tintelix/schema";

export const networkToolsQuestions: Question[] = [
  {
    id: "net-no-ping",
    lesson: "linux-network-tools",
    step: "unreachable",
    level: 2,
    type: "tradeoff",
    prompt: "A server doesn't answer ping. What does that tell you?",
    options: [
      { text: "Not much: ask ss and curl", why: "Many servers drop ping on purpose, so silence proves nothing; ss shows the port and curl the reply." },
      { text: "It's down, so restart it", why: "It may be up and serving customers, with ping turned off." },
      { text: "Its web server has stopped", why: "ping doesn't touch the web server: a machine can answer ping with nginx stopped, or ignore ping with it running." },
    ],
    answer: 0,
  },
  {
    id: "net-502",
    lesson: "linux-network-tools",
    step: "bad-gateway",
    level: 2,
    type: "choice",
    prompt: "curl through port 80 gets 502 Bad Gateway, in nginx's own page. Where do you look?",
    options: ["The API behind nginx", "nginx itself", "The network between you and the server"],
    answer: 0,
    why: "nginx answered, so the machine, the network and nginx are fine; it had nothing to pass the request to. The API on port 3000 is down.",
  },
  {
    id: "net-health",
    lesson: "linux-network-tools",
    step: "health-check",
    level: 2,
    type: "choice",
    prompt: "A monitor asks the shop's site for /v1/products through nginx and gets status 200. What does that tell it?",
    options: ["The whole chain works, nginx to API", "Only that the machine is up and reachable", "Only that nginx is listening on port 80"],
    answer: 0,
    why: "200 means nginx took the request, passed it on, and the API answered properly. With the API down, nginx would say 502.",
  },
];
