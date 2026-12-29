import type { DsaLesson } from "@tintelix/schema";

type Graph = { nodes: number; edges: number[][] };
/** The answer worked out plainly: a group label per computer, merged by relabelling. Every run gives the same answer. */
function answer(g: Graph) {
  const group = Array.from({ length: g.nodes }, (_, i) => i);
  const loops: number[][] = [];
  for (const [a, b] of g.edges) {
    if (group[a!] === group[b!]) loops.push([a!, b!]);
    else {
      const old = group[b!];
      for (let c = 0; c < g.nodes; c++) if (group[c] === old) group[c] = group[a!]!;
    }
  }
  return { groups: new Set(group).size, loops };
}
const preset = (id: string, label: string, edges: number[][], nodes: number, edge?: "one" | "none" | "worst") => {
  const cables = { nodes, edges };
  return { id, label, input: { cables }, expect: answer(cables), ...(edge ? { edge } : {}) };
};
const star = Array.from({ length: 9 }, (_, i) => [0, i + 1]);

/** Lesson 19: groups merge as cables arrive; a cable inside one group closes a loop. */
export const unionFind: DsaLesson = {
  id: "dsa-union-find",
  home: "dsa",
  slug: "union-find",
  topic: "Union-find",
  title: "Are these two connected?",
  promise: "Groups merge as edges arrive; an edge inside a group is a cycle.",
  minutes: 12,
  level: 3,
  runs: {
    slow: { algo: "relabel", label: "Relabel a whole group", listing: "relabel", time: "O(n · e)", space: "O(n)" },
    plain: { algo: "plainUnion", label: "Roots, no tricks", listing: "plain", time: "O(n · e) at worst", space: "O(n)" },
    pattern: { algo: "smartUnion", label: "Union-find", listing: "smart", time: "O(e · α(n)), almost O(e)", space: "O(n)" },
  },
  presets: [
    preset("example", "8 computers", [[0, 1], [2, 3], [1, 3], [4, 5], [5, 6], [3, 0], [6, 4]], 8),
    preset("circles", "Three friend circles", [[0, 1], [1, 2], [3, 4]], 6),
    preset("ring", "A ring of 5", [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]], 5),
    preset("star", "Every cable to 0", star, 10, "worst"),
    preset("apart", "No cables", [], 4, "none"),
    preset("one", "One computer", [], 1, "one"),
  ],
  input: { cables: { kind: "graph", label: "Cables: 0-1 joins computers 0 and 1", nodes: [1, 10], edges: [0, 12], weighted: false, directed: false } },
  counter: "Steps",
  steps: [
    {
      id: "problem",
      part: "problem",
      title: "Are these two connected?",
      short: "Cables",
      text: [
        "Cables arrive one at a time, each joining two computers. Computers joined through any chain of cables can reach each other: they form a **group**.",
        "When the cables are all in, how many groups are there? And which cables were spare, joining two computers that could already reach each other? A spare cable closes a loop.",
      ],
      run: "pattern",
      preset: "example",
      to: "start",
      note: { kind: "tip", text: "Beyond the interview core: BFS from lesson 16 can count groups too. Union-find shines when cables keep arriving and you ask after each one." },
    },
    {
      id: "relabel",
      part: "slow",
      title: "Label every computer with its group",
      short: "Relabel",
      text: [
        "Give each computer a group label, its own number to start. A cable between two computers with the same label closes a loop. Otherwise the groups merge: relabel everyone in one group with the other's label.",
        "Finding everyone in a group means checking all n computers, for every cable that joins: {slowSteps} checks.",
      ],
      run: "slow",
      preset: "example",
    },
    {
      id: "union-find",
      part: "pattern",
      title: "Point at a root instead",
      short: "Roots",
      text: [
        "Make each group a tree. Every computer points at a parent, and the root at the top names the group. To find a computer's group, follow the pointers up. To join two groups, put one root under the other: the smaller group goes under the bigger, so trees stay short. If both computers lead up to the same root, the cable closes a loop.",
        "One more trick, **path compression**: after a walk up, point everything you passed straight at the root, so the next walk is one step. {patternSteps} steps: a couple of short walks per cable, however many computers there are.",
      ],
      run: "pattern",
      preset: "example",
      predict: {
        at: { site: "join", nth: 5 },
        ask: "Next comes cable 3-0. Computer 3 hangs under 2, and 2 hangs under 0. What happens?",
        options: ["The cable closes a loop: 3 and 0 already share a root", "2's group joins 0's group", "3 leaves its group and joins 0"],
        answer: 0,
        check: (f) => (f.site === "loop" ? 0 : f.site === "join" ? 1 : 2),
      },
    },
    {
      id: "compare",
      part: "pattern",
      title: "Pointers beat relabelling",
      short: "Compare",
      text: ["10 computers, every cable to computer 0. For each of the 9 cables, relabelling reads the cable and then checks all 10 computers: {slowSteps} checks. Union-find takes {patternSteps} steps."],
      run: "pattern",
      preset: "star",
      compare: ["slow", "pattern"],
    },
    {
      id: "breaks",
      part: "breaks",
      title: "Without the tricks, trees grow tall",
      short: "Breaks",
      text: [
        "Drop both tricks and always put a's root under b's. With the cables written 0-1, 0-2 and so on, the tree grows into a chain, and each find walks the whole chain: {plainSteps} steps against {patternSteps}.",
        "One more limit: union-find only joins. When a cable is unplugged, it can't split a group; you start again.",
      ],
      run: "plain",
      preset: "star",
      compare: ["plain", "pattern"],
    },
    {
      id: "spot",
      part: "spot",
      title: "When to reach for union-find",
      short: "Spot it",
      text: ["Reach for union-find when connections arrive one by one and you keep asking \"are these two joined yet?\", or when you need to know which edge first closes a loop. The card sums it up."],
      run: "pattern",
      preset: "example",
      from: "end",
    },
    {
      id: "practice",
      part: "practice",
      title: "Your turn",
      short: "Practice",
      text: ["Number of Provinces counts the groups when every cable is in. Redundant Connection asks for the cable that closes the loop: the first one whose ends share a root."],
      run: "pattern",
      preset: "ring",
      from: "end",
    },
    {
      id: "recap",
      part: "recap",
      title: "What to remember",
      short: "Recap",
      text: ["Each group is a tree named by its root. Find follows parents up; union puts the smaller root under the bigger. Compress every path you walk. Same root means already joined, and a new edge there closes a cycle. Almost O(1) per operation."],
      run: "pattern",
      preset: "example",
      from: "end",
    },
  ],
  card: {
    signal: "Connections arrive one by one and you ask whether two things are joined, count groups, or find the edge that makes a cycle",
    reachFor: "Union-find: a parent per node; find follows parents to the root; union links the smaller root under the bigger",
    askYourself: "Do these two lead up to the same root?",
    whyItWorks: "Small-under-big keeps trees short, and path compression flattens every walk: almost O(1) per find",
    trap: "Link roots, not the nodes themselves, and it only joins: removing an edge needs a rebuild",
  },
  practice: [
    { slug: "number-of-provinces", core: false },
    { slug: "redundant-connection", core: false },
  ],
  ask: ["Do connections only ever get added, or removed too?", "Do you need the groups' members, or just whether two are joined?", "Are the nodes numbered 0 to n − 1, or names to map first?"],
  buildsOn: ["dsa-arrays-big-o", "dsa-bfs-dfs"],
  questions: [],
  cheatsheet: [
    { heading: "Find and union", text: ["parent[i] = i to start. find(x): follow parent to the root, then point every node on the way at it. union(a, b): find both roots; if they differ, link the smaller under the bigger."] },
    { heading: "Cycles", text: ["An edge whose ends already share a root closes a cycle. Redundant Connection is the first such edge."] },
    { heading: "Cost", text: ["With both tricks, a run of e operations costs O(e · α(n)), where α grows so slowly it's under 5 for any real n. Without them a find can cost O(n)."] },
  ],
};
