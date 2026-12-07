import type { DsaLesson, Frame } from "@tintelix/schema";

type Graph = { nodes: number; edges: number[][] };
const final = (best: number[]) => best.map((d) => (d === Infinity ? -1 : d));
/** Each run's answer worked out with plain loops: every road for n − 1 rounds, and nearest-first settling picked by a scan. */
function answers(g: Graph) {
  const start = () => Array.from({ length: g.nodes }, (_, i) => (i === 0 ? 0 : Infinity));
  const rounds = start();
  for (let r = 1; r < g.nodes; r++) for (const [a, b, w] of g.edges) if (rounds[a!]! + w! < rounds[b!]!) rounds[b!] = rounds[a!]! + w!;
  const near = start();
  const settled = new Set<number>();
  for (;;) {
    let p = -1;
    for (let i = 0; i < g.nodes; i++) if (!settled.has(i) && near[i]! < Infinity && (p < 0 || near[i]! < near[p]!)) p = i;
    if (p < 0) break;
    settled.add(p);
    for (const [a, b, w] of g.edges) if (a === p && !settled.has(b!) && near[p]! + w! < near[b!]!) near[b!] = near[p]! + w!;
  }
  return { slow: final(rounds), pattern: final(near) };
}
const preset = (id: string, label: string, edges: number[][], nodes: number, edge?: "one" | "none" | "worst") => {
  const roads = { nodes, edges };
  return { id, label, input: { roads }, expect: null, expectByRun: answers(roads), ...(edge ? { edge } : {}) };
};
type G = Extract<Frame["structs"][string], { kind: "graph" }>;
const chain = Array.from({ length: 7 }, (_, i) => [6 - i, 7 - i, 1]);

/** Lesson 18: distances settle nearest first with a priority queue; one road that takes time away breaks it. */
export const dijkstra: DsaLesson = {
  id: "dsa-dijkstra",
  home: "dsa",
  slug: "dijkstra",
  topic: "Dijkstra's shortest path",
  title: "The quickest way across town",
  promise: "Distances settle nearest first with a priority queue.",
  minutes: 14,
  level: 3,
  runs: {
    slow: { algo: "everyRoad", label: "Every road, every round", listing: "rounds", time: "O(n · e)", space: "O(n)" },
    pattern: { algo: "dijkstra", label: "Nearest first", listing: "dijkstra", time: "O((n + e) log n)", space: "O(n + e)" },
  },
  presets: [
    preset("example", "6 places", [[4, 5, 1], [3, 5, 6], [3, 4, 2], [1, 3, 1], [2, 4, 8], [2, 1, 3], [0, 2, 2], [0, 1, 7]], 6),
    preset("detour", "Fewer roads, more minutes", [[0, 1, 10], [0, 2, 1], [2, 3, 1], [3, 1, 1]], 4),
    preset("negative", "A road that saves time", [[0, 1, 2], [0, 2, 5], [2, 1, -4]], 3),
    preset("chain", "A chain, listed from the far end", chain, 8, "worst"),
    preset("cut", "A place you can't reach", [[0, 1, 4], [2, 1, 1]], 3, "none"),
    preset("one", "One place", [], 1, "one"),
  ],
  input: { roads: { kind: "graph", label: "One-way roads: a>b:4 takes 4 minutes", nodes: [1, 8], edges: [0, 14], weighted: true, directed: true, weights: [-9, 99] } },
  counter: "Steps",
  steps: [
    {
      id: "problem",
      part: "problem",
      title: "The quickest way across town",
      short: "Town",
      text: [
        "Each arrow is a one-way road, with the minutes it takes. How quickly can you get from place 0 to every other place? An answer of −1 means you can't get there.",
        "BFS from lesson 16 finds the route with the fewest roads. Here roads take different times: 0 → 1 takes 7 minutes, but 0 → 2 → 1 takes 2 + 3 = 5.",
      ],
      run: "pattern",
      preset: "example",
      to: "start",
      note: { kind: "tip", text: "Beyond the interview core: shortest paths with weights come up less often than BFS. Learn it once lessons 1–17 feel solid." },
    },
    {
      id: "rounds",
      part: "slow",
      title: "Check every road, round after round",
      short: "Rounds",
      text: [
        "Start place 0 at 0 minutes and every other place at ∞. Go through every road: if it gets you somewhere quicker, keep the new time. Repeat until a round improves nothing. Without a loop of roads that saves time, n − 1 rounds always get there; if round n would still improve something, there is such a loop, and no time is ever quickest.",
        "The roads here are listed from the far end, so each round pushes good times only one road further: {slowSteps} checks. This is the Bellman-Ford algorithm.",
      ],
      run: "slow",
      preset: "example",
    },
    {
      id: "dijkstra",
      part: "pattern",
      title: "Settle the nearest place first",
      short: "Nearest",
      text: [
        "Keep a heap of offers, each a time and a place. Take the smallest. That place **settles**: every other offer is slower, and no road takes time away, so nothing can beat it. Then offer each of its roads to the heap.",
        "An offer for a place that has already settled is old, so it's skipped. {patternSteps} steps, O((n + e) log n): each road makes at most one offer, and the heap costs log n. This is Dijkstra's algorithm.",
      ],
      run: "pattern",
      preset: "example",
      predict: {
        at: { site: "push", nth: 4 },
        ask: "Place 2 has settled and offered its roads. Which place settles next?",
        options: ["Place 1, at 5 minutes", "Place 1, at 7 minutes", "Place 4, at 10 minutes"],
        answer: 0,
        check: (f) => {
          const now = (f.structs.town as G).nodes.find((n) => n.mark === "active");
          return now?.id === "4" ? 2 : now?.id === "1" && now.sub === "5" ? 0 : 1;
        },
      },
    },
    {
      id: "compare",
      part: "pattern",
      title: "Settling beats going round again",
      short: "Compare",
      text: ["8 places in a chain, with the roads listed from the far end. Checking every road round after round takes {slowSteps} checks; settling nearest first takes {patternSteps} steps."],
      run: "pattern",
      preset: "chain",
      compare: ["slow", "pattern"],
    },
    {
      id: "breaks",
      part: "breaks",
      title: "A road that takes time away",
      short: "Breaks",
      text: [
        "Road 2 → 1 takes −4 minutes. Place 1 settles at 2, but going 0 → 2 → 1 takes 5 − 4 = 1. A settled place never changes, so Dijkstra answers 2, and that's wrong.",
        "Settling nearest first relies on no road taking time away. With a negative road, go back to checking every road round after round: it finds 1.",
      ],
      run: "pattern",
      preset: "negative",
    },
    {
      id: "spot",
      part: "spot",
      title: "When to reach for Dijkstra",
      short: "Spot it",
      text: ["Reach for Dijkstra when roads have different costs, none negative, and you need the cheapest way from one start. If every road costs the same, BFS is enough. The card sums it up."],
      run: "pattern",
      preset: "example",
      from: "end",
    },
    {
      id: "practice",
      part: "practice",
      title: "Your turn",
      short: "Practice",
      text: ["Network Delay Time is this lesson's problem: the answer is the slowest of the quickest times. In Swim in Rising Water, a route costs its highest step, not the sum. Cheapest Flights Within K Stops limits the stops, so go round every road k + 1 times instead, working each round from a copy of the last round's prices so one round can't chain two flights."],
      run: "pattern",
      preset: "cut",
      from: "end",
    },
    {
      id: "recap",
      part: "recap",
      title: "What to remember",
      short: "Recap",
      text: ["Keep a heap of (time, place) offers. Take the smallest; if its place hasn't settled, it settles at that time and offers its roads. Skip old offers. O((n + e) log n), and only when no road is negative; otherwise check every road for n − 1 rounds."],
      run: "pattern",
      preset: "example",
      from: "end",
    },
  ],
  card: {
    signal: "Cheapest or quickest route from one start, where roads cost different amounts and none is negative",
    reachFor: "Dijkstra: a min-heap of (cost, node); settle the nearest, then offer its edges",
    askYourself: "Of everything reached but not settled, what's nearest right now?",
    whyItWorks: "With no negative edge, nothing still in the heap can lead somewhere quicker than its smallest offer",
    trap: "A negative edge can beat a settled time: use Bellman-Ford. Equal costs: plain BFS is enough",
  },
  practice: [
    { slug: "network-delay-time", core: false },
    { slug: "swim-in-rising-water", core: false },
    { slug: "cheapest-flights-within-k-stops", core: false },
  ],
  ask: ["Can an edge cost less than nothing (a negative weight)?", "From one start, or between every pair of places?", "What should a place you can't reach give back?"],
  buildsOn: ["dsa-heaps", "dsa-bfs-dfs"],
  questions: [],
  cheatsheet: [
    { heading: "Dijkstra", text: ["Push (0, start). Pop the smallest; skip it if that node has settled; otherwise settle it and push (d + w, next) for every edge that improves next's time."] },
    { heading: "Negative edges", text: ["One negative edge can beat a settled time. Bellman-Ford checks every edge for n − 1 rounds instead: O(n · e). One more round that still improves means a loop that saves time, so no shortest time exists."] },
    { heading: "Cost", text: ["O((n + e) log n) time with a binary heap, O(n + e) space. If every edge costs the same, BFS gives the same answer in O(n + e)."] },
  ],
};
