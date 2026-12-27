import type { Question } from "@tintelix/schema";

export const mapsNavigationQuestions: Question[] = [
  {
    id: "maps-tile-store",
    lesson: "maps-navigation",
    step: "tiles",
    level: 1,
    type: "number",
    prompt: "Phones ask for 12 million map tiles a second, and the CDN answers 98% of them. How many tile requests a second reach the tile store?",
    answer: 240000,
    unit: "a second",
    trap: 11760000,
    why: "Only the 2% the CDN misses go on: 0.02 × 12,000,000 = 240,000 a second. A few points of hit rate is a lot of store traffic.",
    model: { inputs: { mode: 3 }, output: "originRate" },
  },
  {
    id: "maps-circle",
    lesson: "maps-navigation",
    step: "every-road",
    level: 2,
    type: "choice",
    prompt: "Why does a plain shortest-path search (Dijkstra's) get so slow on long trips?",
    options: ["It spreads in a circle, so twice the trip means four times the junctions", "It has to try every possible route between the start and the end, one by one", "Road speeds keep changing while the search is running"],
    answer: 0,
    why: "The search spreads in every direction until it reaches the destination, so its work grows with the circle's area: hundreds of thousands of junctions for a 40 km trip.",
  },
  {
    id: "maps-shortcuts",
    lesson: "maps-navigation",
    step: "shortcuts",
    level: 3,
    type: "tradeoff",
    prompt: "Plain route searches at 80,000 a second would need at least 25,000 cores. What helps most?",
    options: [
      { text: "Prepare the graph with shortcut edges between important roads", why: "A search walks local streets near each end and hops along shortcuts between: about 1,000 junctions, and around 40 cores in all." },
      { text: "Cache every route that has been asked for before", why: "Routes depend on the start, the end and today's traffic, so few requests repeat exactly." },
      { text: "Add cores until the searches keep up at the busiest hour", why: "At least 25,000 cores, and doubling a trip's length quadruples its search." },
    ],
    answer: 0,
  },
];
