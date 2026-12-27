import type { Question } from "@tintelix/schema";

export const dhcpQuestions: Question[] = [
  {
    id: "dhcp-dora",
    lesson: "net-dhcp",
    step: "dora",
    level: 1,
    type: "order",
    prompt: "A phone joins a café's Wi-Fi. Put DHCP's four messages in order.",
    items: ["Discover: the phone broadcasts, asking for a server", "Offer: a server offers a free address", "Request: the phone broadcasts which offer it takes", "Acknowledge: the server confirms the lease"],
    why: "Discover, offer, request, ack: DORA. The request is broadcast too, so any other server that made an offer knows it lost.",
  },
  {
    id: "dhcp-what-it-gets",
    lesson: "net-dhcp",
    step: "what-it-gets",
    level: 1,
    type: "choice",
    prompt: "What does a phone leave DHCP with?",
    options: ["An IP address, a mask, a default gateway and a DNS server", "Just an IP address, to use for as long as it likes", "An IP address and the router's MAC address"],
    answer: 0,
    why: "With all four it can AND addresses with the mask, find the gateway for everything off the subnet, and turn names into addresses. The router's MAC it learns later, with ARP.",
  },
  {
    id: "dhcp-renew",
    lesson: "net-dhcp",
    step: "lease",
    level: 1,
    type: "number",
    prompt: "A phone is given an address on a 4-hour lease. After how many hours does it first ask to keep it?",
    answer: 2,
    unit: "hours",
    trap: 4,
    why: "It renews at the halfway point, asking the server directly, and usually keeps the same address for another 4 hours. A phone that has left stops renewing.",
    model: { inputs: { mode: 2 }, output: "renewHours" },
  },
];
