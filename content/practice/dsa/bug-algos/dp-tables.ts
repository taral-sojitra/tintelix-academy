import type { Tracer } from "@tintelix/dsa";

type Paths = { grid: string[] };
const nums = (n: number) => Array.from({ length: n }, (_, i) => String(i));
const ways = (n: number) => `${n} way${n === 1 ? "" : "s"}`;

/** Unique paths that keeps the bigger of the two counts instead of adding them: every cell ends at 1 way. */
export function keepsMax(t: Tracer, { grid }: Paths) {
  const rows = grid.length;
  const cols = grid[0]!.length;
  const tb = t.table("paths", nums(rows), nums(cols));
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
      paths[r]![c] = Math.max(up, left);
      if (r > 0 && grid[r - 1]![c] !== "#") tb.mark(r - 1, c, "compare");
      if (c > 0 && grid[r]![c - 1] !== "#") tb.mark(r, c - 1, "compare");
      tb.put(r, c, paths[r]![c]!);
      tb.mark(r, c, up && left ? "bad" : "active");
      if (up && left) t.at("bad", `(${r}, ${c}): ${ways(up)} from above and ${left} from the left are different ways in, yet it keeps only the bigger, ${paths[r]![c]}`);
      else t.at("fill", `(${r}, ${c}): ${up} from above, ${left} from the left: ${paths[r]![c]}`);
    }
  repaint();
  const v = paths[rows - 1]![cols - 1]!;
  if (grid[rows - 1]![cols - 1] !== "#") tb.mark(rows - 1, cols - 1, "found");
  t.at("done", `It says ${v} way${v === 1 ? "" : "s"} across`);
  t.result(v);
}
