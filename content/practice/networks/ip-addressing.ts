import type { Question } from "@tintelix/schema";

export const ipAddressingQuestions: Question[] = [
  {
    id: "ip-42-in-bits",
    lesson: "net-ip-addressing",
    step: "thirty-two-bits",
    level: 1,
    type: "choice",
    prompt: "The last number of 192.168.1.42 is 8 bits. Which bits are they?",
    options: ["00101010", "00101100", "01010100"],
    answer: 0,
    why: "From the left the bits are worth 128, 64, 32, 16, 8, 4, 2 and 1, and 42 is 32 + 8 + 2.",
  },
  {
    id: "ip-usable-22",
    lesson: "net-ip-addressing",
    step: "network-size",
    level: 2,
    type: "number",
    prompt: "A network is a /22. How many addresses can its devices use?",
    answer: 1022,
    unit: "addresses",
    trap: 254,
    why: "A /22 leaves 10 host bits: 2^10 = 1,024 addresses. The first names the network and the last is the broadcast address, so 1,022 are left for devices.",
    model: { inputs: { mode: 2, prefixLen: 22 }, output: "hosts" },
  },
  {
    id: "ip-what-server-sees",
    lesson: "net-ip-addressing",
    step: "public-private",
    level: 1,
    type: "choice",
    prompt: "Your laptop is 192.168.1.42 on your home network. Which address does a website see your requests come from?",
    options: ["Your home router's one public address", "192.168.1.42, the laptop's own address", "None: private addresses can't reach websites"],
    answer: 0,
    why: "192.168.0.0/16 is private, reused in millions of homes, and routers on the internet won't carry it. Everything leaves from the router's public address.",
  },
];
