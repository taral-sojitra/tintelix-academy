import type { Question } from "@tintelix/schema";

export const bandwidthQuestions: Question[] = [
  {
    id: "bw-which-word",
    lesson: "net-bandwidth",
    step: "three-words",
    level: 1,
    type: "choice",
    prompt: "Your plan is 100 Mbit/s, but a download from London arrives at 5.6 Mbit/s. What is the 5.6?",
    options: ["The throughput: what really arrives", "The bandwidth: the width of the pipe", "The latency: how long each bit takes"],
    answer: 0,
    why: "Bandwidth is the pipe's capacity, 100 Mbit/s. Throughput is what actually gets through it. Latency is a time, not a rate.",
  },
  {
    id: "bw-less-loss",
    lesson: "net-bandwidth",
    step: "loss",
    level: 2,
    type: "number",
    prompt: "One TCP connection gets 5.6 Mbit/s over an 80 ms round trip with 0.1% loss. With the same round trip, loss falls to 0.025%. About how fast can it go now?",
    answer: 11.3,
    unit: "Mbit/s",
    trap: 22.5,
    why: "Speed goes with 1 over the square root of the loss. A quarter of the loss is twice the speed, not four times: about 11.3 Mbit/s.",
    model: { inputs: { mode: 3, lossPct: 0.025 }, output: "lossLimitMbps" },
  },
  {
    id: "bw-what-helps",
    lesson: "net-bandwidth",
    step: "what-helps",
    level: 2,
    type: "tradeoff",
    prompt: "A 100 MB download from a server an 80 ms round trip away runs at 5.6 Mbit/s on a 100 Mbit/s plan, held back by 0.1% loss. Which change speeds it up most?",
    options: [
      { text: "Download from a mirror with a 10 ms round trip", why: "An eighth of the round trip is eight times the speed: about 45 Mbit/s, so the file takes 18 s instead of 2 min." },
      { text: "Upgrade the plan to 1 Gbit/s", why: "The plan wasn't the limit: one connection still tops out at 5.6 Mbit/s, using half a percent of the new pipe." },
      { text: "Open 4 connections to the same server", why: "Each gets its own share, so about 22 Mbit/s: four times faster, but half what the nearby mirror gives." },
    ],
    answer: 0,
  },
];
