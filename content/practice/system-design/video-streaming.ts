import type { Question } from "@tintelix/schema";

export const videoStreamingQuestions: Question[] = [
  {
    id: "video-peak-tbps",
    lesson: "video-streaming",
    step: "the-ask",
    level: 1,
    type: "number",
    prompt: "At peak, 5 million viewers stream at about 5 megabits a second each. How many terabits a second is that in all?",
    answer: 25,
    unit: "Tbps",
    trap: 5,
    why: "5,000,000 × 5 Mbps = 25,000,000 Mbps, which is 25 Tbps. No single store sends that: the bytes have to come from copies near the viewers.",
    model: { inputs: {}, output: "peakTbps" },
  },
  {
    id: "video-ladder",
    lesson: "video-streaming",
    step: "encode",
    level: 2,
    type: "choice",
    prompt: "Why encode each title into 6 qualities, each cut into 4-second segments?",
    options: ["The player picks each segment's quality, so a slow patch lowers the picture", "Segments take less storage than one long file at each quality", "So each viewer can choose one quality before the video starts"],
    answer: 0,
    why: "The player measures its speed and buffer and picks the quality of every next segment. A slow patch lowers the picture for a while instead of stalling it.",
  },
  {
    id: "video-release-night",
    lesson: "video-streaming",
    step: "release",
    level: 3,
    type: "tradeoff",
    prompt: "A big new title goes live everywhere at the same minute. How should the edge caches get it?",
    options: [
      { text: "Push it to every edge before it's released", why: "Release times are known from the schedule, so the edges have the title before the first viewer presses play." },
      { text: "Copy it to each edge after that edge's first few misses for it", why: "At the moment demand peaks no edge has it yet: the edge serves just 59% and the origin is 515% busy." },
      { text: "Serve it from the origin on the first night only", why: "The origin can send about 2 Tbps, far short of a hit title's viewers on its first night." },
    ],
    answer: 0,
  },
];
