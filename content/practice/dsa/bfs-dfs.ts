import type { Question } from "@tintelix/schema";

export const bfsDfsQuestions: Question[] = [
  {
    id: "graph-stack-swap",
    lesson: "dsa-bfs-dfs",
    step: "dfs",
    level: 1,
    type: "choice",
    prompt: "Counting islands, you swap the flood's queue for a stack. What changes?",
    options: ["Only the order the cells are visited in", "The number of islands it finds", "Each cell is now visited twice"],
    answer: 0,
    why: "Depth first dives down one path before backing up, but it still claims every land cell once: same steps, same islands.",
  },
  {
    id: "graph-mark-when",
    lesson: "dsa-bfs-dfs",
    step: "breaks",
    level: 2,
    type: "choice",
    prompt: "When should a flood mark a cell as claimed?",
    options: ["As it goes into the queue", "As it comes out of the queue", "Once the whole island is done"],
    answer: 0,
    why: "Marked on the way out, two neighbours can both queue the same cell before either takes it; marked on the way in, each cell is queued once.",
  },
  {
    id: "graph-fewest-steps",
    lesson: "dsa-bfs-dfs",
    step: "spot",
    level: 2,
    type: "choice",
    prompt: "In a maze, which flood promises that each cell's number is its fewest steps from the start?",
    options: ["Breadth first, with a queue", "Depth first, with a stack", "Either: both reach every cell"],
    answer: 0,
    why: "Breadth first finishes each ring before the next, so a cell is first reached by a shortest route. Depth first may take the long way round.",
  },
];
