import type { TTable, Tracer } from "@tintelix/dsa";

type Paths = { grid: string[] };
type Edit = { a: string; b: string };

const nums = (n: number) => Array.from({ length: n }, (_, i) => String(i));

/** The grid as a table: rocks drawn as # and kept marked through every frame. */
function board(t: Tracer, id: string, grid: string[]) {
  const tb = t.table(id, nums(grid.length), nums(grid[0]?.length ?? 0));
  const rocks: [number, number][] = [];
  grid.forEach((row, r) => [...row].forEach((ch, c) => ch === "#" && rocks.push([r, c])));
  const repaint = () => {
    tb.clearMarks();
    for (const [r, c] of rocks) {
      tb.put(r, c, "#");
      tb.mark(r, c, "bad");
    }
  };
  repaint();
  return { tb, repaint };
}

/** The slow way: ways(r, c) asks the cell above and the cell to the left, recursively; the same cells get asked again and again. */
export function askAgain(t: Tracer, { grid }: Paths) {
  const rows = grid.length;
  const cols = grid[0]!.length;
  const { tb, repaint } = board(t, "asked", grid);
  const asked = grid.map((row) => [...row].map(() => 0));
  const ways = (r: number, c: number): number => {
    if (r < 0 || c < 0) return 0;
    t.count();
    if (grid[r]![c] === "#") return 0;
    asked[r]![c]!++;
    tb.put(r, c, `${asked[r]![c]}×`);
    repaint();
    tb.mark(r, c, "active");
    t.at("call", r === 0 && c === 0 ? "ways(0, 0): the start, 1 way" : `ways(${r}, ${c}) asks the cell above and the cell to the left${asked[r]![c]! > 1 ? `: asked ${asked[r]![c]} times now` : ""}`);
    if (r === 0 && c === 0) return 1;
    return ways(r - 1, c) + ways(r, c - 1);
  };
  t.at("start", `Ask ways(${rows - 1}, ${cols - 1}); each cell counts how often it's asked`);
  const v = ways(rows - 1, cols - 1);
  repaint();
  t.at("done", `${v} way${v === 1 ? "" : "s"} across`);
  t.result(v);
}

/** The pattern: fill the grid row by row; each cell is the ways from above plus the ways from the left. */
export function fillGrid(t: Tracer, { grid }: Paths) {
  const rows = grid.length;
  const cols = grid[0]!.length;
  const { tb, repaint } = board(t, "paths", grid);
  const paths = grid.map((row) => [...row].map(() => 0));
  t.at("start", "Fill each cell with the number of ways to reach it, row by row");
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      t.count();
      if (grid[r]![c] === "#") continue;
      repaint();
      if (r === 0 && c === 0) {
        paths[0]![0] = 1;
        tb.put(0, 0, 1);
        tb.mark(0, 0, "active");
        t.at("first", "The start: 1 way to be here");
        continue;
      }
      const up = r > 0 ? paths[r - 1]![c]! : 0;
      const left = c > 0 ? paths[r]![c - 1]! : 0;
      paths[r]![c] = up + left;
      if (r > 0 && grid[r - 1]![c] !== "#") tb.mark(r - 1, c, "compare");
      if (c > 0 && grid[r]![c - 1] !== "#") tb.mark(r, c - 1, "compare");
      tb.put(r, c, up + left);
      tb.mark(r, c, "active");
      t.at("fill", `(${r}, ${c}): ${up} from above + ${left} from the left = ${up + left}`);
    }
  repaint();
  const v = paths[rows - 1]![cols - 1]!;
  if (grid[rows - 1]![cols - 1] !== "#") tb.mark(rows - 1, cols - 1, "found");
  t.at("done", `${v} way${v === 1 ? "" : "s"} across`);
  t.result(v);
}

/** Edit distance: cell (i, j) is the fewest edits that turn a's first i letters into b's first j. */
export function editTable(t: Tracer, { a, b }: Edit) {
  const n = a.length;
  const m = b.length;
  const tb: TTable = t.table("edits", ["", ...a], ["", ...b]);
  const d = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 0; i <= n; i++) tb.put(i, 0, i);
  for (let j = 0; j <= m; j++) tb.put(0, j, j);
  t.at("start", "Row 0 and column 0: turning a prefix into nothing, or nothing into a prefix, takes one edit per letter");
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++) {
      t.count();
      tb.clearMarks();
      if (a[i - 1] === b[j - 1]) {
        d[i]![j] = d[i - 1]![j - 1]!;
        tb.mark(i - 1, j - 1, "compare");
        tb.put(i, j, d[i]![j]!);
        tb.mark(i, j, "active");
        t.at("match", `${a[i - 1]} = ${b[j - 1]}: no edit, copy the diagonal ${d[i]![j]}`);
      } else {
        const best = Math.min(d[i - 1]![j - 1]!, d[i - 1]![j]!, d[i]![j - 1]!);
        d[i]![j] = 1 + best;
        tb.mark(i - 1, j - 1, "compare");
        tb.mark(i - 1, j, "compare");
        tb.mark(i, j - 1, "compare");
        tb.put(i, j, d[i]![j]!);
        tb.mark(i, j, "active");
        t.at("fill", `${a[i - 1]} ≠ ${b[j - 1]}: 1 + the smallest of replace ${d[i - 1]![j - 1]}, delete ${d[i - 1]![j]}, insert ${d[i]![j - 1]} = ${d[i]![j]}`);
      }
    }
  tb.clearMarks();
  // Walk back from the corner along the cells the answer came through.
  for (let i = n, j = m; ; ) {
    tb.mark(i, j, "found");
    if (i === 0 && j === 0) break;
    if (i > 0 && j > 0 && (a[i - 1] === b[j - 1] ? d[i]![j] === d[i - 1]![j - 1] : d[i]![j] === d[i - 1]![j - 1]! + 1)) {
      i--;
      j--;
    } else if (i > 0 && d[i]![j] === d[i - 1]![j]! + 1) i--;
    else j--;
  }
  const v = d[n]![m]!;
  t.at("done", `${a || "nothing"} → ${b || "nothing"}: ${v} edit${v === 1 ? "" : "s"}`);
  t.result(v);
}
