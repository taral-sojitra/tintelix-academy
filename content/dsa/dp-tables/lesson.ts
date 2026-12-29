import type { DsaLesson, Frame } from "@tintelix/schema";

/** The answers worked out plainly: a paths grid and an edit-distance table. The two grid runs agree. */
function answers(grid: string[], a: string, b: string) {
  const cols = grid[0]!.length;
  const paths = grid.map(() => Array<number>(cols).fill(0));
  grid.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      if (ch === "#") return;
      paths[r]![c] = r === 0 && c === 0 ? 1 : (r ? paths[r - 1]![c]! : 0) + (c ? paths[r]![c - 1]! : 0);
    }),
  );
  const ways = paths.at(-1)!.at(-1)!;
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i]![j] = a[i - 1] === b[j - 1] ? d[i - 1]![j - 1]! : 1 + Math.min(d[i - 1]![j - 1]!, d[i - 1]![j]!, d[i]![j - 1]!);
  return { slow: ways, pattern: ways, edit: d[a.length]![b.length]! };
}
const preset = (id: string, label: string, grid: string[], a: string, b: string, edge?: "empty" | "one" | "none" | "worst") => ({
  id,
  label,
  input: { grid, a, b },
  expect: null,
  expectByRun: answers(grid, a, b),
  ...(edge ? { edge } : {}),
});
type Table = Extract<Frame["structs"][string], { kind: "table" }>;

/** Lesson 21: a table fills cell by cell: grid paths, then edit distance. */
export const dpTables: DsaLesson = {
  id: "dsa-dp-tables",
  home: "dsa",
  slug: "dp-tables",
  topic: "DP tables",
  title: "Fill the grid, read the answer",
  promise: "A table fills cell by cell: grid paths, then edit distance.",
  minutes: 15,
  level: 3,
  runs: {
    slow: { algo: "askAgain", label: "Ask the cells before", listing: "ask", time: "O(2^(rows + cols))", space: "O(rows + cols) stack", args: ["grid"] },
    pattern: { algo: "fillGrid", label: "Fill the grid", listing: "grid", time: "O(rows × cols)", space: "O(rows × cols)", args: ["grid"] },
    edit: { algo: "editTable", label: "Edit distance", listing: "edit", time: "O(n × m)", space: "O(n × m)", args: ["a", "b"] },
  },
  presets: [
    preset("example", "3 × 4, one rock · horse → ros", ["....", ".#..", "...."], "horse", "ros"),
    preset("open", "5 × 5, no rocks · kitten → sitting", [".....", ".....", ".....", ".....", "....."], "kitten", "sitting", "worst"),
    preset("maze", "A wall you'd walk back round · abc → abc", ["....", "###.", "....", ".###", "...."], "abc", "abc", "none"),
    preset("blocked", "A rock on the start · flaw → lawn", ["#...", "...."], "flaw", "lawn"),
    preset("one", "One cell · nothing → a", ["."], "", "a", "one"),
    preset("empty", "One row · two empty words", ["....."], "", "", "empty"),
  ],
  input: {
    grid: { kind: "grid", label: "Grid rows: . is open, # is a rock", rows: [1, 5], cols: [1, 5], cells: ".#" },
    a: { kind: "text", label: "From", alphabet: "a-z", length: [0, 7] },
    b: { kind: "text", label: "To", alphabet: "a-z", length: [0, 7] },
  },
  counter: "Steps",
  steps: [
    {
      id: "problem",
      part: "problem",
      title: "Fill the grid, read the answer",
      short: "Grid",
      text: [
        "A robot starts in the top-left cell and must reach the bottom-right one. It moves only right or down, and can't enter a rock (#). How many different routes are there?",
        "Every route into a cell arrives from the cell above or the cell to its left. So the ways into a cell are the ways into the cell above plus the ways into the cell to its left.",
      ],
      run: "pattern",
      preset: "example",
      to: "start",
    },
    {
      id: "slow",
      part: "slow",
      title: "Ask the cells before, recursively",
      short: "Ask",
      text: [
        "Write that rule as a recursion: ways(r, c) = ways(r − 1, c) + ways(r, c − 1). Each cell here shows how many times it's asked. The cells near the start are asked again and again: {slowSteps} calls for 12 cells.",
      ],
      run: "slow",
      preset: "example",
    },
    {
      id: "pattern",
      part: "pattern",
      title: "Fill the grid, row by row",
      short: "Fill",
      text: [
        "Fill the cells in reading order instead: row by row, left to right. When you reach a cell, the one above and the one to its left are already done. A rock stays at 0 ways.",
        "Each cell is worked out once: {patternSteps} steps, O(rows × cols). The answer sits in the bottom-right corner.",
      ],
      run: "pattern",
      preset: "example",
    },
    {
      id: "edit",
      part: "pattern",
      title: "Two words in one table: edit distance",
      short: "Edits",
      text: [
        "How few edits turn one word into another, if an edit inserts, deletes or replaces a letter? Put one word down the side and the other across the top. Cell (i, j) holds the fewest edits that turn the first i letters into the first j.",
        "If the two letters match, no edit is needed: copy the diagonal. Otherwise it's 1 plus the smallest of replace (diagonal), delete (above) and insert (left). {editSteps} cells, and the answer is in the corner.",
      ],
      run: "edit",
      preset: "example",
      predict: {
        at: { site: "fill", nth: 4 },
        ask: "Next cell: o against o. What goes in it?",
        options: ["1: the letters match, so copy the diagonal", "2: one more than the smallest neighbour", "0: matching letters cost nothing at all"],
        answer: 0,
        check: (f) => {
          const tb = f.structs.edits as Table;
          const r = tb.marks.findIndex((row) => row.includes("active"));
          const v = r < 0 ? null : tb.cells[r]![tb.marks[r]!.indexOf("active")];
          return v === 1 ? 0 : v === 2 ? 1 : 2;
        },
      },
    },
    {
      id: "compare",
      part: "pattern",
      title: "Filling beats asking",
      short: "Compare",
      text: ["5 rows by 5 columns, no rocks. Asking recursively makes {slowSteps} calls; filling takes {patternSteps} steps, one per cell."],
      run: "pattern",
      preset: "open",
      compare: ["slow", "pattern"],
    },
    {
      id: "breaks",
      part: "breaks",
      title: "When the route has to double back",
      short: "Breaks",
      text: [
        "Here the only way through runs left along the middle row, and the robot can't move left, so the table says 0. That's right for this problem.",
        "But let the robot move in all four directions and the table has no order to fill in: cell (2, 0) would need (2, 1), which would need (2, 0) back. Moves that can loop need a graph search instead: BFS from lesson 16 says whether the robot can get through, and in how few moves.",
      ],
      run: "pattern",
      preset: "maze",
    },
    {
      id: "spot",
      part: "spot",
      title: "When to reach for a DP table",
      short: "Spot it",
      text: ["Reach for a table when the answer depends on two things at once: a row and a column, or how far you are into each of two strings. Say what cell (i, j) means, then fill so its neighbours come first. The card sums it up."],
      run: "edit",
      preset: "example",
      from: "end",
    },
    {
      id: "practice",
      part: "practice",
      title: "Your turn",
      short: "Practice",
      text: ["Unique Paths is the grid with no rocks. Longest Common Subsequence fills a table like edit distance, keeping matches instead of counting edits. Edit Distance is this lesson's second table. Maximal Square reads the three cells above and to the left."],
      run: "edit",
      preset: "example",
      from: "end",
    },
    {
      id: "recap",
      part: "recap",
      title: "What to remember",
      short: "Recap",
      text: ["Say what cell (i, j) means. Fill row 0 and column 0 first, then every cell from neighbours already filled. The answer is usually in the corner. Each cell is worked out once: O(rows × cols), and keeping just two rows cuts the space."],
      run: "pattern",
      preset: "example",
      from: "end",
    },
  ],
  card: {
    signal: "A grid, or two strings compared letter by letter, where a cell's answer comes from the cells above, left and diagonal",
    reachFor: "A DP table: say what cell (i, j) means, fill it row by row from its neighbours, read the answer in the corner",
    askYourself: "Which neighbours does this cell need, and are they filled by the time I get here?",
    whyItWorks: "Every cell is worked out once from cells already done: rows × cols steps instead of exponentially many calls",
    trap: "Off by one: row and column 0 stand for empty prefixes, so cell (i, j) compares letters i − 1 and j − 1",
  },
  practice: [
    { slug: "unique-paths", core: false },
    { slug: "longest-common-subsequence", core: false },
    { slug: "edit-distance", core: true },
    { slug: "maximal-square", core: true },
  ],
  ask: ["Which moves are allowed: right and down only, or any direction?", "Do you need the count, the best value, or the actual path or edits?", "Can the strings be empty, and do they share an alphabet?"],
  buildsOn: ["dsa-dp-1d"],
  questions: [],
  cheatsheet: [
    { heading: "Grid paths", text: ["paths[0][0] = 1; a rock is 0; every other cell is paths[r − 1][c] + paths[r][c − 1]. Fill row by row."] },
    { heading: "Edit distance", text: ["d[i][0] = i, d[0][j] = j. Letters match: d[i][j] = d[i − 1][j − 1]. Otherwise 1 + min(replace d[i − 1][j − 1], delete d[i − 1][j], insert d[i][j − 1])."] },
    { heading: "Space", text: ["Each row reads only the row above, so two rows are enough: O(cols) space instead of O(rows × cols)."] },
  ],
};
