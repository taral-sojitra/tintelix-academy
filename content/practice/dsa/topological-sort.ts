import type { Question } from "@tintelix/schema";

export const topologicalSortQuestions: Question[] = [
  {
    id: "topo-counting-wins",
    lesson: "dsa-topological-sort",
    step: "compare",
    level: 2,
    type: "choice",
    prompt: "Why does counting what blocks each course beat scanning again and again for one you can take?",
    options: ["Each arrow is looked at once, not on every pass", "Counting skips the courses with no prerequisites", "Scanning can never place the last course"],
    answer: 0,
    why: "A scan re-reads every course's prerequisites on every pass; the counts are lowered once per arrow: O(nodes + edges).",
  },
  {
    id: "topo-runs-dry",
    lesson: "dsa-topological-sort",
    step: "breaks",
    level: 2,
    type: "choice",
    prompt: "Kahn's queue runs dry with 3 courses still not placed. What does that tell you?",
    options: ["There's a cycle, so no order exists", "Those 3 can be taken in any order", "The queue should restart from course 0"],
    answer: 0,
    why: "Courses in a cycle each wait on another in it, so none of their counts reaches 0: fewer placed than there are means a cycle.",
  },
  {
    id: "topo-kahn-steps",
    lesson: "dsa-topological-sort",
    step: "spot",
    level: 2,
    type: "order",
    prompt: "Put the steps of Kahn's algorithm in order.",
    items: ["Count each course's unmet prerequisites", "Queue every course whose count is 0", "Take a course from the front of the queue", "Lower the count of each course it unlocks"],
    why: "Counts first, then the ready courses; each course taken lowers the counts it unlocks, and any that reach 0 join the queue, round after round.",
  },
];
