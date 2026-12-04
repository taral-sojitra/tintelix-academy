import type { DsaLesson, Frame } from "@tintelix/schema";

/** Each run's answer worked out with plain recursion and a plain queue, so the presets don't trust the traced algorithms. */
function answers(grid: string[]) {
  const R = grid.length;
  const C = grid[0]?.length ?? 0;
  const seen = new Set<string>();
  const sink = (r: number, c: number): void => {
    if (grid[r]?.[c] !== "1" || seen.has(`${r},${c}`)) return;
    seen.add(`${r},${c}`);
    sink(r + 1, c);
    sink(r - 1, c);
    sink(r, c + 1);
    sink(r, c - 1);
  };
  let islands = 0;
  for (let r = 0; r < R; r++)
    for (let c = 0; c < C; c++)
      if (grid[r]![c] === "1" && !seen.has(`${r},${c}`)) {
        islands++;
        sink(r, c);
      }
  let steps = -1;
  if (grid[0]?.[0] === "1") {
    const dist = new Map<string, number>([["0,0", 0]]);
    for (const q: [number, number][] = [[0, 0]]; q.length; ) {
      const [y, x] = q.shift()!;
      if (y === R - 1 && x === C - 1) {
        steps = dist.get(`${y},${x}`)!;
        break;
      }
      for (const [ny, nx] of [[y + 1, x], [y - 1, x], [y, x + 1], [y, x - 1]] as [number, number][])
        if (grid[ny]?.[nx] === "1" && !dist.has(`${ny},${nx}`)) {
          dist.set(`${ny},${nx}`, dist.get(`${y},${x}`)! + 1);
          q.push([ny, nx]);
        }
    }
  }
  return { slow: islands, late: islands, dfs: islands, steps, bfs: islands };
}
const preset = (id: string, label: string, grid: string[], edge?: "one" | "none" | "worst") => ({ id, label, input: { grid }, expect: null, expectByRun: answers(grid), ...(edge ? { edge } : {}) });
type Grid = Extract<Frame["structs"][string], { kind: "grid" }>;
const cell = (f: Frame, r: number, c: number) => (f.structs.grid as Grid).rows[r]?.[c];

/** Lesson 16: rings with a queue, a dive with a stack; grids are graphs too. */
export const bfsDfs: DsaLesson = {
  id: "dsa-bfs-dfs",
  home: "dsa",
  slug: "bfs-dfs",
  topic: "BFS and DFS",
  title: "Count the islands",
  promise: "Rings with a queue, a dive with a stack; grids are graphs too.",
  minutes: 14,
  level: 3,
  runs: {
    slow: { algo: "sweep", label: "Sweep until nothing changes", listing: "sweep", time: "O(cells × sweeps)", space: "O(cells)" },
    late: { algo: "lateMark", label: "Mark on the way out", listing: "late", time: "O(cells), with repeats", space: "O(cells)" },
    dfs: { algo: "dfsIslands", label: "Depth first", listing: "dfs", time: "O(cells)", space: "O(cells)" },
    steps: { algo: "shortestSteps", label: "Fewest steps", listing: "steps", time: "O(cells)", space: "O(cells)" },
    bfs: { algo: "bfsIslands", label: "Breadth first", listing: "bfs", time: "O(cells)", space: "O(cells)" },
  },
  presets: [
    preset("example", "4 × 5, three islands", ["11000", "11000", "00100", "00011"]),
    preset("maze", "A 4 × 4 maze", ["1110", "0011", "1001", "1111"]),
    preset("blob", "All land, 3 × 4", ["1111", "1111", "1111"]),
    preset("snake", "A winding island", ["11111111", "00000001", "11111111", "10000000", "11111111"], "worst"),
    preset("one", "One land cell", ["1"], "one"),
    preset("water", "All water", ["000", "000"], "none"),
  ],
  input: { grid: { kind: "grid", label: "Grid rows: 1 is land, 0 is water", rows: [1, 6], cols: [1, 8], cells: "01" } },
  counter: "Steps",
  steps: [
    {
      id: "problem",
      part: "problem",
      title: "Count the islands",
      short: "Islands",
      text: [
        "1 is land and 0 is water. An island is land joined up, down, left or right (not diagonally). How many islands? Here, 3.",
        "A grid is a graph in disguise: every cell is a node, joined to its four neighbours.",
      ],
      run: "bfs",
      preset: "example",
      to: "start",
    },
    {
      id: "sweep",
      part: "slow",
      title: "Sweep until nothing changes",
      short: "Sweeps",
      text: [
        "Give every land cell its own number. Then sweep the grid again and again, each cell taking the smallest number among its land neighbours. When a sweep changes nothing, count the numbers left.",
        "That's {slowSteps} cell visits here. A long, winding island needs a sweep for almost every bend.",
      ],
      run: "slow",
      preset: "example",
    },
    {
      id: "bfs",
      part: "pattern",
      title: "Flood each island with a queue",
      short: "Breadth first",
      text: [
        "Scan the grid. At land nobody has claimed, start a flood: claim it, put it in a **queue**, and keep taking the front cell and claiming its unclaimed land neighbours. One flood is one island.",
        "The numbers are **rings**: how many steps each cell is from where the flood began. {bfsSteps} steps, every cell once.",
      ],
      run: "bfs",
      preset: "example",
      predict: {
        at: { site: "claim", nth: 3 },
        ask: "Island 1 is finished. The scan moves on to row 0, col 1, which is land. Does it start island 2?",
        options: ["No: it's already part of island 1", "Yes: it's land, so it's a new island"],
        answer: 0,
        check: (f) => (f.site === "found" && f.vars.at === "row 2, col 2" ? 0 : 1),
      },
    },
    {
      id: "dfs",
      part: "pattern",
      title: "Or dive with a stack",
      short: "Depth first",
      text: [
        "Swap the queue for a **stack** and take the newest cell instead of the oldest. The flood now dives down one path before backing up; the numbers show the visiting order.",
        "Same {dfsSteps} steps, same 3 islands. To count regions, either order works.",
      ],
      run: "dfs",
      preset: "example",
    },
    {
      id: "steps",
      part: "pattern",
      title: "Rings are distances",
      short: "Fewest steps",
      text: [
        "Rings have a second use. A breadth-first flood reaches every cell by the fewest possible steps, so a cell's ring is its distance from the start.",
        "Flood this maze from the top-left: the bottom-right is 6 steps away. Depth first can't promise that; it might take the long way round.",
      ],
      run: "steps",
      preset: "maze",
      predict: {
        at: { site: "claim", nth: 3 },
        ask: "Row 1, col 2 is 3 steps from the start. Its neighbour, row 1, col 3, is claimed next. What's its number?",
        options: ["4", "3", "5"],
        answer: 0,
        check: (f) => (cell(f, 1, 3) === 4 ? 0 : cell(f, 1, 3) === 3 ? 1 : 2),
      },
    },
    {
      id: "compare",
      part: "pattern",
      title: "One flood against many sweeps",
      short: "Compare",
      text: ["A winding island: sweeping until nothing changes takes {slowSteps} cell visits, the flood {bfsSteps} steps."],
      run: "bfs",
      preset: "snake",
      compare: ["slow", "bfs"],
    },
    {
      id: "breaks",
      part: "breaks",
      title: "Mark it when it joins, not when it leaves",
      short: "Breaks",
      text: [
        "Claim a cell when it comes out of the queue instead of when it goes in, and two neighbours can both queue the same cell. On solid land that's {lateSteps} steps instead of {bfsSteps}.",
        "Forget to mark cells at all, and the flood goes round in circles for ever.",
      ],
      run: "late",
      preset: "blob",
      compare: ["late", "bfs"],
    },
    {
      id: "spot",
      part: "spot",
      title: "Breadth first or depth first",
      short: "Spot it",
      text: ["Reach for breadth first when you need the fewest steps, and either one when you just need everything that's connected. The card sums it up."],
      run: "bfs",
      preset: "example",
      from: "end",
    },
    {
      id: "practice",
      part: "practice",
      title: "Your turn",
      short: "Practice",
      text: [
        "Number of Islands is this lesson's flood. Rotting Oranges floods from many cells at once, ring by ring. Clone Graph walks every node once, with a map from each node to its copy. Pacific Atlantic Water Flow floods uphill from each ocean and keeps the cells both reach. Evaluate Division is a graph of ratios: walk from one variable to the other, multiplying as you go.",
      ],
      run: "steps",
      preset: "maze",
      from: "end",
    },
    {
      id: "recap",
      part: "recap",
      title: "What to remember",
      short: "Recap",
      text: ["A grid is a graph: cells joined to their neighbours. Flood from a cell with a queue (breadth first: rings, fewest steps) or a stack (depth first: a dive). Mark each cell the moment it's queued, and every cell is handled once."],
      run: "dfs",
      preset: "example",
      from: "end",
    },
  ],
  card: {
    signal: "A grid or a network: count the regions, flood an area, or find the fewest steps between two places",
    reachFor: "Breadth first with a queue for fewest steps; depth first with a stack or recursion to reach everything",
    askYourself: "Do I need the fewest steps, or just everything that's connected?",
    whyItWorks: "Marking a cell when it's first reached means each cell is queued once: O(rows × cols)",
    trap: "Mark cells when you queue them, not when you take them out; and check the grid's edges",
  },
  practice: [
    { slug: "number-of-islands", core: true },
    { slug: "rotting-oranges", core: true },
    { slug: "clone-graph", core: true },
    { slug: "pacific-atlantic-water-flow", core: true },
    { slug: "evaluate-division", core: true },
  ],
  ask: ["Do diagonal neighbours count?", "May I change the grid to mark visited cells?", "How big can the grid get?"],
  buildsOn: ["dsa-stacks-queues"],
  questions: [],
  cheatsheet: [
    { heading: "Breadth first", text: ["Queue the start, marked. While the queue isn't empty: take the front, queue its unmarked neighbours and mark them. Rings come out in order: fewest steps."] },
    { heading: "Depth first", text: ["The same with a stack, or recursion: go as deep as you can, then back up. Good for counting regions and exploring everything."] },
    { heading: "Grids", text: ["Neighbours are (r ± 1, c) and (r, c ± 1). Check the edges before reading a cell. Count regions with one flood per unmarked land cell."] },
  ],
};
