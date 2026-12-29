import type { DsaLesson, Frame } from "@tintelix/schema";

type Graph = { nodes: number; edges: number[][] };
/** Each run's answer worked out with plain loops: the smallest ready course each pass, and a plain Kahn queue. */
function answers(g: Graph) {
  const slow: number[] = [];
  const taken = new Set<number>();
  for (let found = true; found && slow.length < g.nodes; ) {
    found = false;
    for (let c = 0; c < g.nodes; c++)
      if (!taken.has(c) && g.edges.every(([a, b]) => b !== c || taken.has(a!))) {
        taken.add(c);
        slow.push(c);
        found = true;
        break;
      }
  }
  const need = Array<number>(g.nodes).fill(0);
  for (const [, b] of g.edges as [number, number][]) need[b]!++;
  const q = need.flatMap((k, c) => (k ? [] : [c]));
  const kahn: number[] = [];
  while (q.length) {
    const c = q.shift()!;
    kahn.push(c);
    for (const [a, b] of g.edges as [number, number][]) if (a === c && --need[b]! === 0) q.push(b);
  }
  return { slow: slow.length === g.nodes ? slow : [], pattern: kahn.length === g.nodes ? kahn : [] };
}
const preset = (id: string, label: string, edges: number[][], nodes: number, edge?: "one" | "none" | "worst") => {
  const courses = { nodes, edges };
  return { id, label, input: { courses }, expect: null, expectByRun: answers(courses), ...(edge ? { edge } : {}) };
};
type Queue = Extract<Frame["structs"][string], { kind: "queue" }>;
type G = Extract<Frame["structs"][string], { kind: "graph" }>;

/** Lesson 17: courses with no prerequisites left peel off; a cycle never clears. */
export const topologicalSort: DsaLesson = {
  id: "dsa-topological-sort",
  home: "dsa",
  slug: "topological-sort",
  topic: "Topological sort",
  title: "Which course comes first?",
  promise: "Courses with no prerequisites left peel off; a cycle never clears.",
  minutes: 12,
  level: 3,
  runs: {
    slow: { algo: "scanReady", label: "Scan for a ready course", listing: "scan", time: "O(n · (n + e))", space: "O(n)" },
    pattern: { algo: "kahn", label: "Count what's blocking", listing: "kahn", time: "O(n + e)", space: "O(n + e)" },
  },
  presets: [
    preset("example", "6 courses", [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [2, 5]], 6),
    preset("roots", "Two starting points", [[0, 2], [1, 2], [2, 3]], 4),
    preset("cycle", "0 → 1 → 2 → 0", [[0, 1], [1, 2], [2, 0], [2, 3]], 4, "none"),
    preset("chain", "A chain, numbered backwards", [[7, 6], [6, 5], [5, 4], [4, 3], [3, 2], [2, 1], [1, 0]], 8, "worst"),
    preset("free", "Three courses, no rules", [], 3),
    preset("one", "One course", [], 1, "one"),
  ],
  input: { courses: { kind: "graph", label: "Courses: a>b means take a before b", nodes: [1, 8], edges: [0, 10], weighted: false, directed: true } },
  counter: "Steps",
  steps: [
    {
      id: "problem",
      part: "problem",
      title: "Which course comes first?",
      short: "Courses",
      text: [
        "Each arrow means \"take this course before that one\". In what order can you take them all?",
        "Any order that never takes a course before one it needs will do. That's a **topological order**.",
      ],
      run: "pattern",
      preset: "example",
      to: "start",
    },
    {
      id: "scan",
      part: "slow",
      title: "Scan for a course you can take",
      short: "Scan",
      text: ["Again and again, scan the courses for one whose prerequisites are all done, and take it. That's {slowSteps} checks: every pass re-reads every course's prerequisites from scratch."],
      run: "slow",
      preset: "example",
    },
    {
      id: "kahn",
      part: "pattern",
      title: "Count what's blocking each course",
      short: "Count",
      text: [
        "Count each course's unmet prerequisites (the small number on its corner). Courses at 0 are ready, so they go in a queue. Take a ready course, and knock one off the count of every course it unlocks; any that reach 0 join the queue.",
        "Each arrow is looked at once: {patternSteps} steps, O(nodes + edges). This is Kahn's algorithm.",
      ],
      run: "pattern",
      preset: "example",
      predict: {
        at: { site: "take", nth: 1 },
        ask: "Course 0 is taken. Course 1 needed only 0. What happens to it?",
        options: ["Its count drops to 0 and it joins the queue", "Its count drops to 0, but it waits its turn in the scan", "Nothing, until course 2 is taken"],
        answer: 0,
        check: (f) => ((f.structs.ready as Queue).items.includes(1) ? 0 : (f.structs.courses as G).nodes[1]?.sub === "0" ? 1 : 2),
      },
    },
    {
      id: "compare",
      part: "pattern",
      title: "Counting once beats scanning again",
      short: "Compare",
      text: ["A chain of 8 numbered backwards, so the only ready course is always the last one scanned: scanning takes {slowSteps} checks, counting {patternSteps} steps."],
      run: "pattern",
      preset: "chain",
      compare: ["slow", "pattern"],
    },
    {
      id: "breaks",
      part: "breaks",
      title: "A cycle never clears",
      short: "Breaks",
      text: [
        "0 needs 2, 2 needs 1, 1 needs 0. None of their counts can ever reach 0, so the queue runs dry with courses still left.",
        "That's how Kahn's algorithm spots a cycle: fewer courses placed than there are. And no order exists.",
      ],
      run: "pattern",
      preset: "cycle",
    },
    {
      id: "spot",
      part: "spot",
      title: "When to reach for a topological sort",
      short: "Spot it",
      text: ["Reach for a topological sort when tasks come with \"this before that\" rules and you need an order that respects all of them. The card sums it up."],
      run: "pattern",
      preset: "example",
      from: "end",
    },
    {
      id: "practice",
      part: "practice",
      title: "Your turn",
      short: "Practice",
      text: ["Course Schedule asks only whether an order exists: did every course get placed? Course Schedule II asks for the order itself. Reorder Routes points every road towards city 0, a walk that cares which way each arrow points."],
      run: "pattern",
      preset: "cycle",
      from: "end",
    },
    {
      id: "recap",
      part: "recap",
      title: "What to remember",
      short: "Recap",
      text: ["A topological order takes every task after the ones it depends on. Count each task's unmet dependencies, queue the ones at 0, and as each is taken, lower the counts it unlocks: O(nodes + edges). Tasks left over mean a cycle."],
      run: "pattern",
      preset: "example",
      from: "end",
    },
  ],
  card: {
    signal: "Tasks with \"before\" rules: prerequisites, build steps, any order that must respect every arrow",
    reachFor: "Topological sort: keep taking something with no unmet prerequisites (Kahn's queue)",
    askYourself: "What has nothing left blocking it right now?",
    whyItWorks: "Counting unmet prerequisites means each arrow is looked at once: O(nodes + edges)",
    trap: "If the queue runs dry with tasks left, there's a cycle and no order exists: check the count",
  },
  practice: [
    { slug: "course-schedule", core: true },
    { slug: "course-schedule-ii", core: true },
    { slug: "reorder-routes-to-make-all-paths-lead-to-the-city-zero", core: false },
  ],
  ask: ["Can there be a cycle, and what should come back if there is?", "Do you want any valid order, or a particular one?", "How many tasks and rules can there be?"],
  buildsOn: ["dsa-bfs-dfs"],
  questions: [],
  cheatsheet: [
    { heading: "Kahn's algorithm", text: ["Count incoming edges. Queue every node at 0. Take one, add it to the order, and lower the count of each node it points to; queue any that reach 0."] },
    { heading: "Cycles", text: ["If the order ends up shorter than the number of nodes, the rest sit on a cycle or wait on one. Course Schedule is just that check."] },
    { heading: "Cost", text: ["O(nodes + edges) time and space: every node is queued once, every edge lowers one count once."] },
  ],
};
