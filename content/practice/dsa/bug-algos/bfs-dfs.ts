import type { TGrid, Tracer } from "@tintelix/dsa";

type In = { grid: string[] };
/** The changed list of moves: down and right only. */
const STEPS: [number, number][] = [[1, 0], [0, 1]];
const where = (r: number, c: number) => `row ${r}, col ${c}`;
function draw(t: Tracer, grid: string[]): { g: TGrid; R: number; C: number; land: (r: number, c: number) => boolean } {
  const R = grid.length;
  const C = grid[0]?.length ?? 0;
  const g = t.grid("grid", R, C);
  const land = (r: number, c: number) => grid[r]?.[c] === "1";
  for (let r = 0; r < R; r++)
    for (let c = 0; c < C; c++) {
      g.put(r, c, land(r, c) ? "■" : "");
      if (!land(r, c)) g.mark(r, c, "dim");
    }
  return { g, R, C, land };
}

/** Shortest steps whose list of moves holds only down and right: a path that turns up or left is never found. */
export function twoMoves(t: Tracer, { grid }: In) {
  const { g, R, C, land } = draw(t, grid);
  const q = t.queue("queue");
  if (!land(0, 0)) {
    t.at("start", "The top-left is water: no path");
    t.at("none", "No path");
    return t.result(-1);
  }
  const dist = grid.map((row) => [...row].map(() => -1));
  dist[0]![0] = 0;
  g.put(0, 0, 0);
  g.mark(0, 0, "done");
  const work: [number, number][] = [[0, 0]];
  q.push(where(0, 0));
  t.at("start", "Start at the top-left: 0 steps");
  while (work.length) {
    t.count();
    const [y, x] = work.shift()!;
    q.shift();
    if (y === R - 1 && x === C - 1) {
      g.mark(y, x, "found");
      t.at("reach", `The bottom-right is ${dist[y]![x]} steps away`);
      return t.result(dist[y]![x]!);
    }
    for (const [dy, dx] of STEPS) {
      const ny = y + dy;
      const nx = x + dx;
      if (!land(ny, nx) || dist[ny]![nx]! >= 0) continue;
      dist[ny]![nx] = dist[y]![x]! + 1;
      work.push([ny, nx]);
      q.push(where(ny, nx));
      g.put(ny, nx, dist[ny]![nx]!);
      g.mark(ny, nx, "done");
      t.at("claim", `${where(ny, nx)} is ${dist[ny]![nx]} steps from the start`);
    }
    const missed = ([[-1, 0, "up"], [0, -1, "left"]] as const).filter(([dy, dx]) => land(y + dy, x + dx) && dist[y + dy]![x + dx]! < 0);
    if (missed.length) {
      for (const [dy, dx] of missed) g.mark(y + dy, x + dx, "bad");
      t.at("bad", `From ${where(y, x)}, land lies ${missed.map((m) => m[2]).join(" and ")}, but only down and right are tried`);
    }
  }
  t.at("none", "The flood ran out before reaching the bottom-right: it says there's no path");
  t.result(-1);
}
