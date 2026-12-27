import type { Question } from "@tintelix/schema";

export const estimationQuestions: Question[] = [
  {
    id: "estimation-average-rate",
    lesson: "estimation",
    step: "how-many-servers",
    level: 1,
    type: "number",
    prompt: "10 million monthly users, 20% of them on a given day, 40 requests each. About how many requests a second is that on average?",
    answer: 926,
    trap: 4630,
    unit: "a second",
    why: "2 million daily users × 40 = 80 million requests a day; a day has 86,400 seconds, so about 926 a second.",
    model: { inputs: {}, output: "avgRps" },
  },
  {
    id: "estimation-size-for",
    lesson: "estimation",
    step: "busiest-hour",
    level: 1,
    type: "choice",
    prompt: "Average traffic is about 926 requests a second and the busiest hour runs 3× the average. What do you size the servers for?",
    options: ["926 a second, the average", "About 2,800 a second, the busiest hour", "80 million a second, a day's requests at once"],
    answer: 1,
    why: "A plan sized for the average falls over every evening. 926 × 3 ≈ 2,800 a second is what the busiest hour asks for.",
  },
  {
    id: "estimation-steps",
    lesson: "estimation",
    step: "room-to-queue",
    level: 1,
    type: "order",
    prompt: "Put the estimate's steps in order.",
    items: ["Monthly users to daily users", "Daily users to requests a second", "The average to the busiest hour", "The busiest hour to cores at a safe target"],
    why: "Each step feeds the next: users become requests, requests become a peak, and the peak, at a busy target well under 100%, sizes the cores.",
  },
];
