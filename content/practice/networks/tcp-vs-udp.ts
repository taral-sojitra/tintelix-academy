import type { Question } from "@tintelix/schema";

export const tcpVsUdpQuestions: Question[] = [
  {
    id: "tcpudp-udp-adds",
    lesson: "net-tcp-vs-udp",
    step: "udp",
    level: 1,
    type: "choice",
    prompt: "What does UDP add on top of IP?",
    options: ["Ports, a length and a checksum: 8 bytes", "Sequence numbers, so the receiver can reorder", "A short hello, so the sender knows someone listens"],
    answer: 0,
    why: "UDP's whole header is two ports, a length and a checksum. No connection, no numbers, no ACKs, no resending: each datagram stands alone.",
  },
  {
    id: "tcpudp-call-frozen",
    lesson: "net-tcp-vs-udp",
    step: "when-lost",
    level: 2,
    type: "number",
    prompt: "A voice call sends a packet every 20 ms over TCP. 4% of packets are lost, the round trip is 100 ms, and each loss freezes the call for about 1.5 round trips. What share of the time is the call frozen?",
    answer: 30,
    unit: "%",
    trap: 4,
    why: "50 packets a second × 4% = 2 losses a second, each a 150 ms freeze: 300 ms of every 1,000, or 30%. Over UDP the same losses leave just 4% of the sound missing.",
    model: { inputs: { mode: 2, lossPct: 4, rttMs: 100 }, output: "tcpFrozenPct" },
  },
  {
    id: "tcpudp-game",
    lesson: "net-tcp-vs-udp",
    step: "pick",
    level: 2,
    type: "tradeoff",
    prompt: "A multiplayer game sends each player's position 30 times a second. Which transport should carry it?",
    options: [
      { text: "UDP, and let a lost update go", why: "A newer position arrives 33 ms later anyway, so a lost one costs nothing and nothing waits for it." },
      { text: "TCP, so no position update is ever lost", why: "One lost packet holds up every update behind it for a round trip and a half: everyone freezes, then jumps." },
      { text: "UDP, resending each update until it's acknowledged", why: "By the time a resend lands, several newer positions have arrived: it spends bandwidth on news that's out of date." },
    ],
    answer: 0,
  },
];
