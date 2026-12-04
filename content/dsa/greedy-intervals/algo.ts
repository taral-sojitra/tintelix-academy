import type { Tracer } from "@tintelix/dsa";

type Merge = { bookings: number[][] };
type Coins = { coins: number[]; amount: number };

const span = (p: number[]) => (p[0] === p[1] ? String(p[0]) : `${p[0]}–${p[1]}`);
const range = (bookings: number[][]) => ({ min: Math.min(0, ...bookings.map((p) => p[0]!)), max: Math.max(10, ...bookings.map((p) => p[1]!)) });

/** The bookings as bars, in the order given; returns the bars and their ids. */
function drawIn(t: Tracer, bookings: number[][]) {
  const bars = t.intervals("bookings", range(bookings));
  bookings.forEach(([a, b], i) => bars.add(`b${i}`, a!, b!));
  return bars;
}

/** The slow way: compare every pair; merge the first two that overlap, then start the comparing again. */
export function everyPair(t: Tracer, { bookings }: Merge) {
  const bars = drawIn(t, bookings);
  const list = bookings.map((p, i) => ({ id: `b${i}`, from: p[0]!, to: p[1]! }));
  t.at("start", list.length ? "Compare every pair of bookings for an overlap" : "No bookings");
  for (let merged = true; merged; ) {
    merged = false;
    search: for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        t.count();
        const a = list[i]!;
        const b = list[j]!;
        if (a.from <= b.to && b.from <= a.to) {
          const was = [span([a.from, a.to]), span([b.from, b.to])];
          a.from = Math.min(a.from, b.from);
          a.to = Math.max(a.to, b.to);
          list.splice(j, 1);
          bars.clearMarks();
          bars.set(a.id, a.from, a.to);
          bars.remove(b.id);
          bars.mark(a.id, "active");
          t.at("merge", `${was[0]} and ${was[1]} overlap: merge into ${span([a.from, a.to])}, then compare every pair again`);
          merged = true;
          break search;
        }
      }
  }
  list.sort((x, y) => x.from - y.from);
  bars.order(list.map((x) => x.id));
  bars.clearMarks();
  list.forEach((x) => bars.mark(x.id, "done"));
  const out = list.map((x) => [x.from, x.to]);
  t.at("done", `No pair overlaps any more: ${out.length ? out.map(span).join(", ") : "nothing"}`);
  t.result(out);
}

/** A stable merge sort: O(n log n) comparisons, the same count on every engine. */
function mergeSort<T>(xs: T[], cmp: (a: T, b: T) => number): T[] {
  if (xs.length <= 1) return xs;
  const mid = xs.length >> 1;
  const a = mergeSort(xs.slice(0, mid), cmp);
  const b = mergeSort(xs.slice(mid), cmp);
  const out: T[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) out.push(cmp(a[i]!, b[j]!) <= 0 ? a[i++]! : b[j++]!);
  return [...out, ...a.slice(i), ...b.slice(j)];
}

/** The pattern: sort by start, then sweep once; each booking either stretches the last block or starts a new one. */
export function sortSweep(t: Tracer, { bookings }: Merge) {
  const bars = drawIn(t, bookings);
  const out = t.intervals("merged", range(bookings));
  t.at("start", bookings.length ? "Sort the bookings by when they start" : "No bookings");
  // Sorted with a merge sort written out, so the step count is the same in every browser (built-in sorts differ).
  const order = mergeSort(
    bookings.map((p, i) => ({ id: `b${i}`, from: p[0]!, to: p[1]! })),
    (x, y) => {
      t.count();
      return x.from - y.from;
    },
  );
  bars.order(order.map((x) => x.id));
  if (order.length) t.at("sort", `Sorted by start: ${order.map((x) => span([x.from, x.to])).join(", ")}`);
  const blocks: { id: string; from: number; to: number }[] = [];
  for (const x of order) {
    t.count();
    out.clearMarks();
    bars.mark(x.id, "active");
    const last = blocks.at(-1);
    if (last && x.from <= last.to) {
      const before = last.to;
      last.to = Math.max(last.to, x.to);
      out.set(last.id, last.from, last.to);
      out.mark(last.id, "active");
      t.at("extend", x.to <= before ? `${span([x.from, x.to])} sits inside ${span([last.from, before])}: the block keeps its end` : `${span([x.from, x.to])} starts before ${before}: stretch the block to ${span([last.from, last.to])}`);
    } else {
      const block = { id: `m${blocks.length}`, from: x.from, to: x.to };
      blocks.push(block);
      out.add(block.id, block.from, block.to);
      out.mark(block.id, "active");
      t.at("new", last ? `${span([x.from, x.to])} starts after ${last.to}: a new block` : `${span([x.from, x.to])} starts the first block`);
    }
    bars.mark(x.id, "done");
  }
  bars.clearMarks();
  out.clearMarks();
  blocks.forEach((b) => out.mark(b.id, "done"));
  const res = blocks.map((b) => [b.from, b.to]);
  t.at("done", `Merged: ${res.length ? res.map(span).join(", ") : "nothing"}`);
  t.result(res);
}

/** Greedy coins: take the biggest coin that still fits, again and again. Fast, but only right for some sets of coins. */
export function biggestFirst(t: Tracer, { coins, amount }: Coins) {
  const sorted = [...coins].sort((a, b) => b - a);
  const shown = t.array("coins", sorted);
  // The coins taken so far, redrawn as the row grows.
  t.array("taken", []);
  const taken: number[] = [];
  let left = amount;
  t.set("left", left);
  t.at("start", `Make ${amount}, biggest coin first`);
  sorted.forEach((c, i) => {
    shown.clearMarks();
    shown.mark(i, "active");
    while (c <= left) {
      t.count();
      left -= c;
      taken.push(c);
      t.set("left", left);
      t.array("taken", taken).mark(taken.length - 1, "active");
      t.at("take", `Take a ${c}: ${left} left`);
    }
    t.count();
  });
  shown.clearMarks();
  const v = left === 0 ? taken.length : -1;
  t.at("done", left === 0 ? `${taken.length} coin${taken.length === 1 ? "" : "s"}: ${taken.join(" + ") || "none needed"}` : `${left} is left and no coin fits: −1`);
  t.result(v);
}
