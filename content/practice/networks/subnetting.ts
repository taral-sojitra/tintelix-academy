import type { Question } from "@tintelix/schema";

export const subnettingQuestions: Question[] = [
  {
    id: "subnet-27",
    lesson: "net-subnetting",
    step: "other-sizes",
    level: 2,
    type: "choice",
    prompt: "A /24 is cut into /27 subnets. How many addresses can devices use in each one?",
    options: ["30", "32", "62"],
    answer: 0,
    why: "A /27 borrows 3 bits, leaving 5 host bits: 32 addresses. Two go to the network and broadcast addresses, so 30 are for devices.",
  },
  {
    id: "subnet-same-street",
    lesson: "net-subnetting",
    step: "same-or-not",
    level: 2,
    type: "choice",
    prompt: "Host A is 192.168.1.42/26. Which of these can A reach directly, without going through the router?",
    options: ["192.168.1.60", "192.168.1.70", "192.168.1.130"],
    answer: 0,
    why: "With a /26, A's subnet runs from .0 to .63. A ANDs both addresses with the mask: .60 gives .0 like A, so it's sent straight across; .70 and .130 go to the default gateway.",
  },
  {
    id: "subnet-class-waste",
    lesson: "net-subnetting",
    step: "cidr",
    level: 2,
    type: "number",
    prompt: "Before 1993, a company with 2,000 devices was too big for a class C, so it got a class B of 65,536 addresses. What share of them were spare?",
    answer: 97,
    unit: "%",
    trap: 3,
    why: "(65,536 − 2,000) ÷ 65,536 ≈ 97% spare. CIDR lets it have a /21 instead: 2,048 addresses, about 2% spare.",
    model: { inputs: { mode: 3 }, output: "classWastePct" },
  },
];
