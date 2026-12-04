import type { TGrid, Tracer } from "@tintelix/dsa";

type In = { grid: string[] };
const STEPS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const where = (r: number, c: number) => `row ${r}, col ${c}`;

/** Draws the grid: water blank and dimmed, unclaimed land as ■. */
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

/** The slow way: number every land cell, then sweep again and again, each cell taking its smallest land neighbour's number. */
export function sweep(t: Tracer, { grid }: In) {
  const { g, R, C, land } = draw(t, grid);
  const label = grid.map((row, r) => [...row].map((ch, c) => (ch === "1" ? r * C + c + 1 : 0)));
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (label[r]![c]) g.put(r, c, label[r]![c]!);
  t.at("start", "Every land cell gets its own number");
  for (let pass = 1; ; pass++) {
    let changed = 0;
    for (let r = 0; r < R; r++)
      for (let c = 0; c < C; c++) {
        t.count();
        if (!land(r, c)) continue;
        g.mark(r, c, null);
        for (const [dy, dx] of STEPS) {
          const n = label[r + dy]?.[c + dx];
          if (n && n < label[r]![c]!) {
            label[r]![c] = n;
            changed++;
            g.mark(r, c, "active");
          }
        }
        g.put(r, c, label[r]![c]!);
      }
    t.at("pass", changed ? `Sweep ${pass}: ${changed} number${changed === 1 ? "" : "s"} got smaller` : `Sweep ${pass}: nothing changed`);
    if (!changed) break;
  }
  const islands = new Set(label.flat().filter(Boolean)).size;
  t.set("islands", islands);
  t.at("done", `${islands} number${islands === 1 ? " is" : "s are"} left: ${islands} island${islands === 1 ? "" : "s"}`);
  t.result(islands);
}

/** One flood per island, the queue or stack deciding the order. Breadth first labels rings; depth first labels the visiting order. */
function flood(t: Tracer, { grid }: In, kind: "bfs" | "dfs" | "late") {
  const { g, R, C, land } = draw(t, grid);
  const seen = grid.map((row) => [...row].map(() => false));
  // Cells waiting to be explored: a stack for depth first, a queue otherwise.
  const stack = kind === "dfs" ? t.stack("stack") : null;
  const queue = kind === "dfs" ? null : t.queue("queue");
  const add = (label: string) => (stack ?? queue)!.push(label);
  const take = () => (stack ? stack.pop() : queue!.shift());
  let islands = 0;
  t.set("islands", 0);
  t.at("start", "Scan the grid for land that isn't claimed yet");
  for (let r = 0; r < R; r++)
    for (let c = 0; c < C; c++) {
      t.count();
      if (!land(r, c) || seen[r]![c]) continue;
      islands++;
      t.set("islands", islands);
      t.set("at", where(r, c));
      const ring = new Map<string, number>([[`${r},${c}`, 0]]);
      const work: [number, number][] = [[r, c]];
      let order = 0;
      if (kind !== "late") seen[r]![c] = true;
      if (kind === "bfs") g.put(r, c, 0);
      g.mark(r, c, kind === "bfs" ? "done" : "compare");
      add(where(r, c));
      t.at("found", `New land at ${where(r, c)}: island ${islands}, flood it`);
      while (work.length) {
        t.count();
        const [y, x] = kind === "dfs" ? work.pop()! : work.shift()!;
        take();
        if (kind === "late") {
          if (seen[y]![x]) {
            t.at("again", `${where(y, x)} came out of the queue again: already claimed`);
            continue;
          }
          seen[y]![x] = true;
          g.put(y, x, ++order);
          g.mark(y, x, "done");
          t.at("claim", `Claim ${where(y, x)} as it comes out of the queue`);
        }
        if (kind === "dfs") {
          g.put(y, x, ++order);
          g.mark(y, x, "done");
          t.at("visit", `Take the newest cell, ${where(y, x)}: visit number ${order}`);
        }
        for (const [dy, dx] of STEPS) {
          const ny = y + dy;
          const nx = x + dx;
          if (!land(ny, nx) || seen[ny]![nx]) continue;
          work.push([ny, nx]);
          add(where(ny, nx));
          if (kind === "late") continue;
          seen[ny]![nx] = true;
          if (kind === "bfs") {
            const d = ring.get(`${y},${x}`)! + 1;
            ring.set(`${ny},${nx}`, d);
            g.put(ny, nx, d);
            g.mark(ny, nx, "done");
            t.at("claim", `Claim ${where(ny, nx)}: ring ${d}`);
          } else g.mark(ny, nx, "compare");
        }
      }
    }
  t.at("done", `${islands} island${islands === 1 ? "" : "s"}`);
  t.result(islands);
}

export const bfsIslands = (t: Tracer, input: In) => flood(t, input, "bfs");
export const dfsIslands = (t: Tracer, input: In) => flood(t, input, "dfs");
export const lateMark = (t: Tracer, input: In) => flood(t, input, "late");

/** Fewest steps from the top-left to the bottom-right through land: a cell's ring is its distance. */
export function shortestSteps(t: Tracer, { grid }: In) {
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
  }
  t.at("none", "The flood ran out before reaching the bottom-right: no path");
  t.result(-1);
}
