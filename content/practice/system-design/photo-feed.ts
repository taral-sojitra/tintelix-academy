import type { Question } from "@tintelix/schema";

export const photoFeedQuestions: Question[] = [
  {
    id: "photos-push",
    lesson: "photo-feed",
    step: "push",
    level: 1,
    type: "choice",
    prompt: "Why build each person's feed when posts are made, rather than when the feed is opened?",
    options: ["Feeds are opened about a thousand times for every post", "A post takes up less space once it's copied into feeds", "Followers can then reorder their own feeds as they like"],
    answer: 0,
    why: "Building on open costs 200 lookups per load, a thousand times for every post. Pushing pays once per follower when posting: about 8,681 writes a second here, a small share of the fan-out tier.",
  },
  {
    id: "photos-celebrity",
    lesson: "photo-feed",
    step: "celebrity",
    level: 2,
    type: "number",
    prompt: "An account with 80 million followers posts, and the fan-out tier writes 200,000 feed entries a second. How many seconds does pushing that one post take?",
    answer: 400,
    unit: "s",
    trap: 4000,
    why: "80,000,000 ÷ 200,000 = 400 s, nearly 7 minutes, while everyone else's posts wait for the same workers.",
    model: { inputs: { mode: 4 }, output: "celebDrainSec" },
  },
  {
    id: "photos-hybrid",
    lesson: "photo-feed",
    step: "hybrid",
    level: 3,
    type: "tradeoff",
    prompt: "Follower counts run from zero to tens of millions. How should feeds be built?",
    options: [
      { text: "Push posts from accounts under a million followers; pull bigger ones on open", why: "No push takes more than about 5 s, and following a few huge accounts adds only a few small lookups per load." },
      { text: "Push every post into every follower's feed, whatever the account's size", why: "One celebrity post takes about 7 minutes and holds up everyone else's." },
      { text: "Build every feed from the accounts followed, each time it's opened", why: "Each load does 200 lookups, about 11.6 million a second at peak, far beyond what the posts store can take." },
    ],
    answer: 0,
  },
];
