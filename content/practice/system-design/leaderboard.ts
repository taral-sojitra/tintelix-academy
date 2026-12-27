import type { Question } from "@tintelix/schema";

export const leaderboardQuestions: Question[] = [
  {
    id: "board-count-rank",
    lesson: "leaderboard",
    step: "it-breaks",
    level: 2,
    type: "number",
    prompt: "A player's rank is one plus how many players have a higher score. For an average player among 10 million, that counts about 5 million index entries, at 10 million entries a second. How long does one rank check take?",
    answer: 500,
    unit: "ms",
    trap: 5,
    why: "5,000,000 ÷ 10,000,000 a second = 0.5 s, 500 ms of a core per check, with about 17,000 checks a second at peak.",
    model: { inputs: { mode: 2 }, output: "rankMs" },
  },
  {
    id: "board-ties",
    lesson: "leaderboard",
    step: "details",
    level: 2,
    type: "choice",
    prompt: "Two players have the same score. How do you keep their ranks from flickering between looks?",
    options: ["Fold the time into the score: whoever got there first ranks higher", "Pick between the two at random every time someone looks", "Put whichever of the two was updated last in memory first, whenever that changes"],
    answer: 0,
    why: "Higher points first, then the earlier time, gives every player one fixed place, so ranks never swap back and forth.",
  },
  {
    id: "board-split",
    lesson: "leaderboard",
    step: "bigger",
    level: 3,
    type: "tradeoff",
    prompt: "One global leaderboard grows too big for one machine. How should it be split?",
    options: [
      { text: "By score range", why: "Each shard holds a band of scores, so a rank is your rank in your band plus the counts of the bands above: one shard, plus a few small counts." },
      { text: "By player ID, so each shard holds an even share of the players", why: "Players with any score sit on every shard, so finding one rank means asking every shard and adding up." },
      { text: "Copy the whole board onto more machines and spread the reads", why: "Each copy still holds every player, so the board is no smaller on any machine." },
    ],
    answer: 0,
  },
];
