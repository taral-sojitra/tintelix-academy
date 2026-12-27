import type { Question } from "@tintelix/schema";

export const arpQuestions: Question[] = [
  {
    id: "arp-one-link",
    lesson: "net-arp",
    step: "mac-addresses",
    level: 1,
    type: "choice",
    prompt: "Why does every router write new MAC addresses into a frame before passing it on?",
    options: ["A MAC address only means something on one link", "New MAC addresses hide who first sent the frame", "The IP header has no room left for MAC addresses"],
    answer: 0,
    why: "IP addresses get a packet across the world; MAC addresses only get a frame to the next box on the same link, so each hop needs its own.",
  },
  {
    id: "arp-cache-time",
    lesson: "net-arp",
    step: "cache-it",
    level: 2,
    type: "tradeoff",
    prompt: "How long should a device keep an ARP answer before asking again?",
    options: [
      { text: "About a minute", why: "Packets in that time go straight out with no question, and if the router is replaced its new MAC is learned within a minute." },
      { text: "Forever, so it never has to ask the same question twice", why: "A replaced router's new MAC would never be learned, and frames would keep going to a card that's gone." },
      { text: "Not at all: ask afresh before sending every packet", why: "Every packet needs a broadcast that wakes every device: in the lesson's 20-device network, 11,400 frames a minute to read and throw away." },
    ],
    answer: 0,
  },
  {
    id: "arp-no-cache-noise",
    lesson: "net-arp",
    step: "the-cost",
    level: 2,
    type: "number",
    prompt: "A laptop sends 600 packets a minute to the router. With no ARP cache, each packet needs its own broadcast question, read by the 19 other devices on the network. How many frames a minute must those devices read?",
    answer: 11400,
    unit: "frames a minute",
    trap: 600,
    why: "600 questions a minute × 19 devices = 11,400 frames to read and throw away. A 60 s cache cuts it to 19 a minute.",
    model: { inputs: { mode: 3 }, output: "noiseNoCache" },
  },
];
