import type { Question } from "@tintelix/schema";

export const proximityServiceQuestions: Question[] = [
  {
    id: "proximity-two-bands",
    lesson: "proximity-service",
    step: "it-breaks",
    level: 2,
    type: "choice",
    prompt: "Places have one index on latitude and another on longitude. Why is \"within 2 km of here\" still slow?",
    options: ["Each index matches a band around the world, tens of thousands of rows", "Databases can't index decimal numbers such as latitude and longitude", "Coordinates change too often for an index to keep up"],
    answer: 0,
    why: "Two one-dimensional indexes can't answer a two-dimensional question: about 80,000 rows per search here. What's needed is one key where nearby places sort next to each other.",
  },
  {
    id: "proximity-cell-size",
    lesson: "proximity-service",
    step: "geohash",
    level: 3,
    type: "tradeoff",
    prompt: "A geohash's length sets the cell size. Searching for places within 2 km, what length do you pick?",
    options: [
      { text: "Medium cells: about 40 reads and 9,000 candidates", why: "At length 6, 40 cells cover the circle and its neighbours, and about 3,770 of the 8,930 candidates are really within 2 km: around 11 ms." },
      { text: "Big cells, so each search reads just a handful of them", why: "Few reads, but thousands of wasted candidates to measure in every search." },
      { text: "Tiny cells, so almost every candidate is a real match", why: "Hundreds of reads for every search to cover the circle." },
    ],
    answer: 0,
  },
  {
    id: "proximity-index-size",
    lesson: "proximity-service",
    step: "in-memory",
    level: 1,
    type: "number",
    prompt: "The search index holds only a cell and an ID for each of 200 million places, 16 bytes each. How many GB is it?",
    answer: 3.2,
    unit: "GB",
    trap: 32,
    why: "200,000,000 × 16 bytes = 3.2 billion bytes, about 3.2 GB: small enough to keep in memory, with a full copy on every search server.",
    model: { inputs: { mode: 4 }, output: "indexGb" },
  },
];
