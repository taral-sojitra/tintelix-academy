import type { Question } from "@tintelix/schema";

export const dijkstraQuestions: Question[] = [
  {
    id: "dij-not-bfs",
    lesson: "dsa-dijkstra",
    step: "problem",
    level: 1,
    type: "choice",
    prompt: "Roads take different numbers of minutes. Why isn't breadth first enough to find the quickest times?",
    options: ["Fewest roads isn't always fewest minutes", "It can't follow one-way roads", "It only works on grids of cells"],
    answer: 0,
    why: "Breadth first counts roads: 0 → 1 is one road but 7 minutes, while 0 → 2 → 1 is two roads and only 5.",
  },
  {
    id: "dij-negative-road",
    lesson: "dsa-dijkstra",
    step: "breaks",
    level: 3,
    type: "tradeoff",
    prompt: "Roads take different times, and one road takes 4 minutes away. Which way finds the quickest times?",
    options: [
      { text: "Check every road, round after round", why: "It keeps improving until nothing changes, so a road that takes time away still counts." },
      { text: "Dijkstra, settling the nearest first", why: "A settled place never changes, so a later road that takes time away can beat it unnoticed." },
      { text: "Breadth first, by fewest roads", why: "It counts roads, not minutes, so it can miss the quickest route anyway." },
    ],
    answer: 0,
  },
  {
    id: "dij-why-settle",
    lesson: "dsa-dijkstra",
    step: "spot",
    level: 2,
    type: "choice",
    prompt: "Dijkstra takes the smallest offer from its heap and settles that place for good. Why is that safe?",
    options: ["Every other offer is slower, and no road takes time away", "It's always the offer that was made first", "It's always the route with the fewest roads"],
    answer: 0,
    why: "Any other route goes through a slower offer, and with no negative road nothing after it can bring the time back down.",
  },
];
