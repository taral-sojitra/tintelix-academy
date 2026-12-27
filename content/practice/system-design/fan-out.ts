import type { Question } from "@tintelix/schema";

export const fanOutQuestions: Question[] = [
  {
    id: "fanout-celebrity",
    lesson: "fan-out",
    step: "celebrity",
    level: 2,
    type: "number",
    prompt: "With fan-out on write, a celebrity with 10,000,000 followers posts, and the workers have 500,000 feed writes a second to spare. How long until the last follower sees the post?",
    answer: 20,
    unit: "s",
    trap: 0.05,
    why: "One feed write per follower: 10,000,000 ÷ 500,000 = 20 s. And every post they make costs the same again.",
    model: { inputs: { mode: 1 }, output: "deliverSec" },
  },
  {
    id: "fanout-pull",
    lesson: "fan-out",
    step: "pull",
    level: 1,
    type: "choice",
    prompt: "With fan-out on read, nothing is copied when someone posts. What does it cost instead?",
    options: ["Every app open fetches and merges posts from every followed account", "Every post is copied into every follower's feed", "A celebrity's post takes about 20 s to reach every one of their followers"],
    answer: 0,
    why: "Celebrities cost nothing extra, but someone following 200 accounts makes 200 lookups every time they open the app: 4,000,000 a second here, and feeds load slowly.",
  },
  {
    id: "fanout-hybrid",
    lesson: "fan-out",
    step: "hybrid",
    level: 3,
    type: "tradeoff",
    prompt: "Most accounts have a few hundred followers, but a few have millions. How should feeds be built?",
    options: [
      { text: "Push normal accounts' posts; pull celebrities' posts on open", why: "An open reads the ready-made feed plus the few celebrities followed: 6 lookups, 120,000 a second, and a celebrity's post shows for everyone at once." },
      { text: "Push every post into every follower's feed", why: "A celebrity's post becomes 10 million writes, and the last follower waits 20 s." },
      { text: "Build every feed from scratch when it's opened", why: "Every open does 200 lookups, 4 million a second, and feeds load slowly." },
    ],
    answer: 0,
  },
];
