import type { Question } from "@tintelix/schema";

export const natQuestions: Question[] = [
  {
    id: "nat-source-seen",
    lesson: "net-nat",
    step: "rewrite-out",
    level: 1,
    type: "choice",
    prompt: "A laptop at 192.168.1.42:51000, behind a home router whose public address is 203.0.113.10, opens a connection. What source does the server see?",
    options: ["203.0.113.10 and a port the router picked", "192.168.1.42:51000, the laptop's own address", "203.0.113.10:80, the port for web traffic"],
    answer: 0,
    why: "The router swaps the private source for its public address and a fresh port, and records the pair. The server never learns the laptop exists.",
  },
  {
    id: "nat-entries",
    lesson: "net-nat",
    step: "map-back",
    level: 2,
    type: "number",
    prompt: "A small office has 50 devices behind one public address, each with 60 open connections. How many entries does the NAT table hold?",
    answer: 3000,
    unit: "entries",
    trap: 50,
    why: "Every connection gets its own outside port, not every device: 50 × 60 = 3,000 entries, under 5% of the 64,512 ports one address offers.",
    model: { inputs: { mode: 2, devices: 50, connsPerDevice: 60 }, output: "natEntries" },
  },
  {
    id: "nat-stranger",
    lesson: "net-nat",
    step: "no-way-in",
    level: 2,
    type: "choice",
    prompt: "A stranger sends a packet to your home's public address on port 22. Nobody inside asked for it. What happens?",
    options: ["The router drops it: no table entry matches", "The router passes it to every device at home", "The router sends it to whichever device used 22"],
    answer: 0,
    why: "Replies get in because they match an entry made on the way out. An unasked packet matches nothing, unless you've added a port forward for it.",
  },
];
