/** Lesson 20's listings, with site markers (LLD §12). best(i) is the most money from houses 0 to i; before house 0 there's nothing. */
export const listings = {
  both: {
    ts: `export function rob(money: number[]): number { // @start
  const best = (i: number): number => {
    if (i < 0) return 0; // @call
    return Math.max(best(i - 1), best(i - 2) + money[i]); // @return
  };
  return best(money.length - 1); // @done
}`,
    py: `def rob(money):  # @start
    def best(i):
        if i < 0:  # @call
            return 0
        return max(best(i - 1), best(i - 2) + money[i])  # @return
    return best(len(money) - 1)  # @done`,
  },
  memo: {
    ts: `export function rob(money: number[]): number { // @start
  const memo = new Map<number, number>();
  const best = (i: number): number => {
    if (i < 0) return 0; // @call
    if (memo.has(i)) return memo.get(i)!; // @hit
    memo.set(i, Math.max(best(i - 1), best(i - 2) + money[i])); // @return
    return memo.get(i)!;
  };
  return best(money.length - 1); // @done
}`,
    py: `def rob(money):  # @start
    memo = {}
    def best(i):
        if i < 0:  # @call
            return 0
        if i in memo:
            return memo[i]  # @hit
        memo[i] = max(best(i - 1), best(i - 2) + money[i])  # @return
        return memo[i]
    return best(len(money) - 1)  # @done`,
  },
  row: {
    ts: `export function rob(money: number[]): number { // @start
  const best = new Array<number>(money.length).fill(0);
  for (let i = 0; i < money.length; i++) {
    const skip = i >= 1 ? best[i - 1] : 0;
    const take = (i >= 2 ? best[i - 2] : 0) + money[i];
    best[i] = Math.max(skip, take); // @fill @changed
  }
  return money.length ? best[money.length - 1] : 0; // @done
}`,
    py: `def rob(money):  # @start
    best = [0] * len(money)
    for i in range(len(money)):
        skip = best[i - 1] if i >= 1 else 0
        take = (best[i - 2] if i >= 2 else 0) + money[i]
        best[i] = max(skip, take)  # @fill @changed
    return best[-1] if money else 0  # @done`,
  },
  coins: {
    ts: `export function coinChange(coins: number[], amount: number): number { // @start
  const fewest = new Array<number>(amount + 1).fill(Infinity);
  fewest[0] = 0;
  for (let a = 1; a <= amount; a++) {
    for (const c of coins) {
      if (c <= a) fewest[a] = Math.min(fewest[a], fewest[a - c] + 1); // @fill
    }
  }
  return fewest[amount] === Infinity ? -1 : fewest[amount]; // @done
}`,
    py: `def coin_change(coins, amount):  # @start
    fewest = [0] + [float("inf")] * amount
    for a in range(1, amount + 1):
        for c in coins:
            if c <= a:
                fewest[a] = min(fewest[a], fewest[a - c] + 1)  # @fill
    return -1 if fewest[amount] == float("inf") else fewest[amount]  # @done`,
  },
};
