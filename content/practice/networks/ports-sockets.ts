import type { Question } from "@tintelix/schema";

export const portsSocketsQuestions: Question[] = [
  {
    id: "ports-which-program",
    lesson: "net-ports-sockets",
    step: "ports",
    level: 1,
    type: "choice",
    prompt: "A server at one IP address runs a web server and SSH. What decides which program gets an arriving packet?",
    options: ["The destination port in the TCP header", "The order the two programs were started in", "Which network card the packet came in on"],
    answer: 0,
    why: "IP's job ends at the machine. Each program listens on its own port, 443 or 22 here, and the operating system hands it every packet addressed there.",
  },
  {
    id: "ports-two-tabs",
    lesson: "net-ports-sockets",
    step: "sockets",
    level: 2,
    type: "choice",
    prompt: "Two tabs on one laptop both talk to example.com on port 443. How does the laptop tell their replies apart?",
    options: ["Each connection has its own source port", "Each tab gets its own IP address from the router", "The server tags each reply with the tab's number"],
    answer: 0,
    why: "A connection is protocol plus both ends' address and port. The two tabs share everything but the laptop's ephemeral port, and that's enough.",
  },
  {
    id: "ports-held",
    lesson: "net-ports-sockets",
    step: "running-out",
    level: 2,
    type: "number",
    prompt: "An app server opens a fresh database connection for every query, 300 a second, and closes it after. Each closed connection keeps its port for 60 s. How many ports are held at once?",
    answer: 18000,
    unit: "ports",
    trap: 300,
    why: "300 a second × 60 s = 18,000 ports, most of them closed but not yet free. That's 64% of Linux's 28,232; a connection pool needs only a handful.",
    model: { inputs: { mode: 3, connsPerSecond: 300 }, output: "portsInUse" },
  },
];
