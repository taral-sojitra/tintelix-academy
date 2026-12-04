const tsHead = `  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]];`;
const pyHead = `    rows, cols = len(grid), len(grid[0]) if grid else 0
    steps = [(1, 0), (-1, 0), (0, 1), (0, -1)]
    def land(r, c):
        return 0 <= r < rows and 0 <= c < cols and grid[r][c] == "1"`;

/** A flood count: `take` is shift (a queue) or pop (a stack); `late` marks a cell when it leaves, not when it joins. */
function floodTs(take: "shift" | "pop", late: boolean, visitSite: string) {
  const inner = late
    ? `        const [y, x] = work.shift()!;
        if (seen[y][x]) continue; // @again
        seen[y][x] = true; // @claim @changed
        for (const [dy, dx] of steps) {
          const ny = y + dy, nx = x + dx;
          if (grid[ny]?.[nx] === "1" && !seen[ny][nx]) work.push([ny, nx]);
        }`
    : `        const [y, x] = work.${take}()!;${visitSite ? ` // ${visitSite}` : ""}
        for (const [dy, dx] of steps) {
          const ny = y + dy, nx = x + dx;
          if (grid[ny]?.[nx] === "1" && !seen[ny][nx]) {
            seen[ny][nx] = true;${visitSite ? "" : " // @claim @changed"}
            work.push([ny, nx]);
          }
        }`;
  return `export function numIslands(grid: string[]): number { // @start
${tsHead}
  const seen = grid.map((row) => [...row].map(() => false));
  let islands = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] !== "1" || seen[r][c]) continue;
      islands++; // @found${late ? "" : "\n      seen[r][c] = true;"}
      const work = [[r, c]];
      while (work.length) {
${inner}
      }
    }
  }
  return islands; // @done
}`;
}
function floodPy(take: "popleft" | "pop", late: boolean, visitSite: string) {
  const inner = late
    ? `            y, x = work.popleft()
            if seen[y][x]:
                continue  # @again
            seen[y][x] = True  # @claim @changed
            for dy, dx in steps:
                if land(y + dy, x + dx) and not seen[y + dy][x + dx]:
                    work.append((y + dy, x + dx))`
    : `            y, x = work.${take}()${visitSite ? `  # ${visitSite}` : ""}
            for dy, dx in steps:
                ny, nx = y + dy, x + dx
                if land(ny, nx) and not seen[ny][nx]:
                    seen[ny][nx] = True${visitSite ? "" : "  # @claim @changed"}
                    work.append((ny, nx))`;
  const deeper = inner.split("\n").map((l) => "    " + l).join("\n");
  return `def num_islands(grid):  # @start
    from collections import deque
${pyHead}
    seen = [[False] * cols for _ in range(rows)]
    islands = 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] != "1" or seen[r][c]:
                continue
            islands += 1  # @found${late ? "" : "\n            seen[r][c] = True"}
            work = deque([(r, c)])
            while work:
${deeper}
    return islands  # @done`;
}

/** Lesson 16's listings, with site markers (LLD §12). */
export const listings = {
  sweep: {
    ts: `export function numIslands(grid: string[]): number { // @start
${tsHead}
  // Every land cell starts with its own number.
  const label = grid.map((row, r) => [...row].map((ch, c) => (ch === "1" ? r * cols + c + 1 : 0)));
  let changed = true;
  while (changed) {
    changed = false; // @pass
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!label[r][c]) continue;
        for (const [dy, dx] of steps) {
          const n = label[r + dy]?.[c + dx];
          if (n && n < label[r][c]) {
            label[r][c] = n;
            changed = true;
          }
        }
      }
    }
  }
  return new Set(label.flat().filter((n) => n > 0)).size; // @done
}`,
    py: `def num_islands(grid):  # @start
${pyHead}
    # Every land cell starts with its own number.
    label = [[r * cols + c + 1 if grid[r][c] == "1" else 0 for c in range(cols)] for r in range(rows)]
    changed = True
    while changed:
        changed = False  # @pass
        for r in range(rows):
            for c in range(cols):
                if not label[r][c]:
                    continue
                for dy, dx in steps:
                    if land(r + dy, c + dx) and label[r + dy][c + dx] < label[r][c]:
                        label[r][c] = label[r + dy][c + dx]
                        changed = True
    return len({n for row in label for n in row if n})  # @done`,
  },
  late: { ts: floodTs("shift", true, ""), py: floodPy("popleft", true, "") },
  dfs: { ts: floodTs("pop", false, "@visit @changed"), py: floodPy("pop", false, "@visit @changed") },
  steps: {
    ts: `export function shortestSteps(grid: string[]): number { // @start
${tsHead}
  if (grid[0]?.[0] !== "1") return -1; // @none
  const dist = grid.map((row) => [...row].map(() => -1));
  dist[0][0] = 0;
  const queue = [[0, 0]];
  while (queue.length) {
    const [y, x] = queue.shift()!;
    if (y === rows - 1 && x === cols - 1) return dist[y][x]; // @reach
    for (const [dy, dx] of steps) {
      const ny = y + dy, nx = x + dx;
      if (grid[ny]?.[nx] === "1" && dist[ny][nx] < 0) {
        dist[ny][nx] = dist[y][x] + 1; // @claim @changed
        queue.push([ny, nx]);
      }
    }
  }
  return -1; // @none
}`,
    py: `def shortest_steps(grid):  # @start
    from collections import deque
${pyHead}
    if not land(0, 0):
        return -1  # @none
    dist = [[-1] * cols for _ in range(rows)]
    dist[0][0] = 0
    queue = deque([(0, 0)])
    while queue:
        y, x = queue.popleft()
        if (y, x) == (rows - 1, cols - 1):
            return dist[y][x]  # @reach
        for dy, dx in steps:
            ny, nx = y + dy, x + dx
            if land(ny, nx) and dist[ny][nx] < 0:
                dist[ny][nx] = dist[y][x] + 1  # @claim @changed
                queue.append((ny, nx))
    return -1  # @none`,
  },
  bfs: { ts: floodTs("shift", false, ""), py: floodPy("popleft", false, "") },
};
