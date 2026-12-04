/** Lesson 22's listings, with site markers (LLD §12). Bookings arrive as [start, end] pairs; two overlap when one starts no later than the other ends. */
export const listings = {
  pairs: {
    ts: `export function merge(bookings: number[][]): number[][] { // @start
  const list = bookings.map(([a, b]) => [a, b]);
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < list.length && !merged; i++) {
      for (let j = i + 1; j < list.length && !merged; j++) {
        if (list[i][0] <= list[j][1] && list[j][0] <= list[i][1]) {
          list[i] = [Math.min(list[i][0], list[j][0]), Math.max(list[i][1], list[j][1])];
          list.splice(j, 1); // @merge
          merged = true;
        }
      }
    }
  }
  return list.sort((x, y) => x[0] - y[0]); // @done
}`,
    py: `def merge(bookings):  # @start
    blocks = [list(p) for p in bookings]
    merged = True
    while merged:
        merged = False
        for i in range(len(blocks)):
            for j in range(i + 1, len(blocks)):
                if blocks[i][0] <= blocks[j][1] and blocks[j][0] <= blocks[i][1]:
                    blocks[i] = [min(blocks[i][0], blocks[j][0]), max(blocks[i][1], blocks[j][1])]
                    del blocks[j]  # @merge
                    merged = True
                    break
            if merged:
                break
    return sorted(blocks)  # @done`,
  },
  sweep: {
    ts: `export function merge(bookings: number[][]): number[][] { // @start
  const sorted = [...bookings].sort((x, y) => x[0] - y[0]); // @sort @changed
  const blocks: number[][] = [];
  for (const [start, end] of sorted) {
    const last = blocks[blocks.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end); // @extend
    else blocks.push([start, end]); // @new
  }
  return blocks; // @done
}`,
    py: `def merge(bookings):  # @start
    blocks = []
    for start, end in sorted(bookings):  # @sort @changed
        if blocks and start <= blocks[-1][1]:
            blocks[-1][1] = max(blocks[-1][1], end)  # @extend
        else:
            blocks.append([start, end])  # @new
    return blocks  # @done`,
  },
  greedy: {
    ts: `export function fewestCoinsGreedy(coins: number[], amount: number): number { // @start
  let left = amount;
  let count = 0;
  for (const c of [...coins].sort((a, b) => b - a)) {
    while (c <= left) {
      left -= c;
      count++; // @take
    }
  }
  return left === 0 ? count : -1; // @done
}`,
    py: `def fewest_coins_greedy(coins, amount):  # @start
    left, count = amount, 0
    for c in sorted(coins, reverse=True):
        while c <= left:
            left -= c
            count += 1  # @take
    return count if left == 0 else -1  # @done`,
  },
};
