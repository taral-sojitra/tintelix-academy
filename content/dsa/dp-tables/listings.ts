/** Lesson 21's listings, with site markers (LLD §12). The grid arrives as rows of "." and "#"; you start top left, finish bottom right, and move only right or down. */
export const listings = {
  ask: {
    ts: `export function uniquePaths(grid: string[]): number { // @start
  const ways = (r: number, c: number): number => {
    if (r < 0 || c < 0 || grid[r][c] === "#") return 0; // @call
    if (r === 0 && c === 0) return 1;
    return ways(r - 1, c) + ways(r, c - 1);
  };
  return ways(grid.length - 1, grid[0].length - 1); // @done
}`,
    py: `def unique_paths(grid):  # @start
    def ways(r, c):
        if r < 0 or c < 0 or grid[r][c] == "#":  # @call
            return 0
        if r == 0 and c == 0:
            return 1
        return ways(r - 1, c) + ways(r, c - 1)
    return ways(len(grid) - 1, len(grid[0]) - 1)  # @done`,
  },
  grid: {
    ts: `export function uniquePaths(grid: string[]): number { // @start
  const rows = grid.length;
  const cols = grid[0].length;
  const paths = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === "#") continue;
      if (r === 0 && c === 0) paths[r][c] = 1; // @first
      else paths[r][c] = (r > 0 ? paths[r - 1][c] : 0) + (c > 0 ? paths[r][c - 1] : 0); // @fill @changed
    }
  }
  return paths[rows - 1][cols - 1]; // @done
}`,
    py: `def unique_paths(grid):  # @start
    rows, cols = len(grid), len(grid[0])
    paths = [[0] * cols for _ in range(rows)]
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == "#":
                continue
            if r == 0 and c == 0:
                paths[r][c] = 1  # @first
            else:
                paths[r][c] = (paths[r - 1][c] if r else 0) + (paths[r][c - 1] if c else 0)  # @fill @changed
    return paths[-1][-1]  # @done`,
  },
  edit: {
    ts: `export function minDistance(a: string, b: string): number { // @start
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      if (a[i - 1] === b[j - 1]) d[i][j] = d[i - 1][j - 1]; // @match
      else d[i][j] = 1 + Math.min(d[i - 1][j - 1], d[i - 1][j], d[i][j - 1]); // @fill
    }
  }
  return d[a.length][b.length]; // @done
}`,
    py: `def min_distance(a, b):  # @start
    d = [[j if i == 0 else i if j == 0 else 0 for j in range(len(b) + 1)] for i in range(len(a) + 1)]
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            if a[i - 1] == b[j - 1]:
                d[i][j] = d[i - 1][j - 1]  # @match
            else:
                d[i][j] = 1 + min(d[i - 1][j - 1], d[i - 1][j], d[i][j - 1])  # @fill
    return d[len(a)][len(b)]  # @done`,
  },
};
