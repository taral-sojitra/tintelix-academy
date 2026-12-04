import type { TTable, Tracer } from "@tintelix/dsa";

type Robber = { houses: number[] };
type Coins = { coins: number[]; amount: number };

const cols = (n: number) => Array.from({ length: n }, (_, i) => String(i));

/** The street as a table row: each house's money. */
function street(t: Tracer, houses: number[], rows: string[]): TTable {
  const tb = t.table("street", rows, cols(houses.length));
  houses.forEach((m, i) => tb.put(0, i, m));
  return tb;
}

/** best(i) = the most money from houses 0 to i, written straight from the choice: skip house i, or take it and skip i − 1. Before house 0 there's nothing: 0. */
function recurse(t: Tracer, houses: number[], memo: TTable | null) {
  const tree = t.tree("calls");
  const known = new Map<number, number>();
  let ids = 0;
  const go = (i: number, parent?: string): number => {
    t.count();
    const id = `c${++ids}`;
    tree.node(id, `b(${i})`, parent);
    if (memo && known.has(i)) {
      const v = known.get(i)!;
      tree.sub(id, `= ${v}`);
      tree.mark(id, "found");
      memo.clearMarks();
      memo.mark(1, i, "found");
      t.at("hit", `b(${i}) is in the memo: ${v}, no calls below it`);
      memo.clearMarks();
      return v;
    }
    tree.mark(id, "active");
    if (parent) tree.mark(parent, "compare");
    t.at("call", i ? `b(${i}): skip house ${i}, or take its ${houses[i]} and skip house ${i - 1}?` : `b(0): take house 0's ${houses[0]}, or nothing?`);
    const skip = i >= 1 ? go(i - 1, id) : 0;
    const take = (i >= 2 ? go(i - 2, id) : 0) + houses[i]!;
    const v = Math.max(skip, take);
    tree.sub(id, `= ${v}`);
    tree.mark(id, "done");
    if (memo) {
      known.set(i, v);
      memo.put(1, i, v);
      memo.clearMarks();
      memo.mark(1, i, "active");
    }
    t.at("return", `b(${i}) = the better of skip ${skip} and take ${take}: ${v}${memo ? ", stored in the memo" : ""}`);
    memo?.clearMarks();
    return v;
  };
  t.at("start", houses.length ? `Ask b(${houses.length - 1}): the most from all ${houses.length} houses` : "No houses: nothing to take");
  const v = houses.length ? go(houses.length - 1) : 0;
  t.at("done", `The most you can take is ${v}`);
  t.result(v);
}

/** The slow way: try both choices at every house, recursively; the same smaller questions get asked again and again. */
export function tryBoth(t: Tracer, { houses }: Robber) {
  street(t, houses, ["money"]);
  recurse(t, houses, null);
}

/** The same recursion with a memo: each b(i) is worked out once, then read back. */
export function remember(t: Tracer, { houses }: Robber) {
  const memo = street(t, houses, ["money", "memo"]);
  recurse(t, houses, memo);
}

/** The pattern: fill best[0], best[1], … left to right; each cell reads only the two before it. */
export function fillRow(t: Tracer, { houses }: Robber) {
  const n = houses.length;
  const tb = street(t, houses, ["money", "best"]);
  const best: number[] = [];
  t.at("start", n ? "Fill best[i], the most from houses 0 to i, left to right" : "No houses: nothing to take");
  for (let i = 0; i < n; i++) {
    t.count();
    const skip = i >= 1 ? best[i - 1]! : 0;
    const take = (i >= 2 ? best[i - 2]! : 0) + houses[i]!;
    best.push(Math.max(skip, take));
    tb.clearMarks();
    if (i >= 1) tb.mark(1, i - 1, "compare");
    if (i >= 2) tb.mark(1, i - 2, "compare");
    tb.mark(0, i, "compare");
    tb.put(1, i, best[i]!);
    tb.mark(1, i, "active");
    t.at("fill", `best[${i}] = the better of skip ${skip} and take ${take}: ${best[i]}`);
  }
  tb.clearMarks();
  // Walk back to the houses the best total takes.
  const took: number[] = [];
  for (let i = n - 1; i >= 0; ) {
    if (i >= 1 && best[i] === best[i - 1]) i--;
    else {
      took.unshift(i);
      i -= 2;
    }
  }
  for (const i of took) tb.mark(0, i, "found");
  const v = n ? best[n - 1]! : 0;
  t.at("done", n ? `The most is ${v}: houses ${took.join(", ")}` : "No houses: 0");
  t.result(v);
}

/** Coin change: fewest[a] for every amount a from 0 up, each trying every coin and reading a cell to its left. */
export function coinRow(t: Tracer, { coins, amount }: Coins) {
  const shown = t.array("coins", coins);
  const tb = t.table("fewest", [""], cols(amount + 1));
  const fewest = Array<number>(amount + 1).fill(Infinity);
  fewest[0] = 0;
  tb.put(0, 0, 0);
  t.at("start", `0 needs 0 coins; fill every amount up to ${amount}`);
  for (let a = 1; a <= amount; a++) {
    tb.clearMarks();
    shown.clearMarks();
    let used = -1;
    coins.forEach((c, j) => {
      t.count();
      if (c <= a && fewest[a - c]! + 1 < fewest[a]!) {
        fewest[a] = fewest[a - c]! + 1;
        used = j;
      }
    });
    tb.put(0, a, fewest[a] === Infinity ? "∞" : fewest[a]!);
    tb.mark(0, a, "active");
    if (used >= 0) {
      tb.mark(0, a - coins[used]!, "compare");
      shown.mark(used, "compare");
    }
    t.at("fill", used >= 0 ? `${a}: one ${coins[used]} on top of ${a - coins[used]!}'s ${fewest[a - coins[used]!]}, so ${fewest[a]} coins` : `${a} can't be made from these coins`);
  }
  tb.clearMarks();
  shown.clearMarks();
  const v = fewest[amount] === Infinity ? -1 : fewest[amount]!;
  t.at("done", v < 0 ? `${amount} can't be made: −1` : `${amount} takes ${v} coin${v === 1 ? "" : "s"}`);
  t.result(v);
}

