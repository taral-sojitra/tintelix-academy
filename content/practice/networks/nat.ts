import type { Question } from "@tintelix/schema";

export const natQuestions: Question[] = [
  {
    id: "nat-out-and-back",
    lesson: "net-nat",
    step: "map-back",
    level: 1,
    type: "order",
    prompt: "Put the laptop's request and its reply in order as they pass through the home router.",
    items: ["The laptop sends from 192.168.1.42:51000", "The router sends it on from 203.0.113.10:40001 and notes the pair", "The server replies to 203.0.113.10:40001", "The router finds port 40001 in its table and passes the reply to the laptop"],
    why: "On the way out the router swaps the private source for its public address and a fresh port, and writes the pair down. The reply comes back to that port, and the table says whose it is.",
  },
  {
    id: "nat-block-share",
    lesson: "net-nat",
    step: "isp-scale",
    level: 2,
    type: "number",
    prompt: "Behind carrier-grade NAT, your home gets a block of 2,000 ports on a shared public address. 25 devices each hold 60 open connections. What share of the block is in use?",
    answer: 75,
    unit: "%",
    trap: 2.3,
    why: "Every connection takes its own port: 25 × 60 = 1,500 of the 2,000, or 75%. A few more busy devices and new connections start failing.",
    model: { inputs: { mode: 4, devices: 25, connsPerDevice: 60 }, output: "homePortsUsedPct" },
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
