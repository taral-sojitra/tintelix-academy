import type { Tracer } from "@tintelix/dsa";

type Merge = { bookings: number[][] };
const span = (p: number[]) => (p[0] === p[1] ? String(p[0]) : `${p[0]}–${p[1]}`);
const range = (bookings: number[][]) => ({ min: Math.min(0, ...bookings.map((p) => p[0]!)), max: Math.max(10, ...bookings.map((p) => p[1]!)) });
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

/** Merge intervals that sets the block's end to the new booking's end: a booking inside the block cuts it short. */
export function setsEnd(t: Tracer, { bookings }: Merge) {
  const bars = t.intervals("bookings", range(bookings));
  bookings.forEach(([a, b], i) => bars.add(`b${i}`, a!, b!));
  const out = t.intervals("merged", range(bookings));
  t.at("start", bookings.length ? "Sort the bookings by when they start" : "No bookings");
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
      last.to = x.to;
      out.set(last.id, last.from, last.to);
      if (x.to < before) {
        out.mark(last.id, "bad");
        t.at("bad", `${span([x.from, x.to])} sits inside ${span([last.from, before])}, yet the block's end becomes ${x.to}: ${x.to}–${before} is lost`);
      } else {
        out.mark(last.id, "active");
        t.at("extend", `${span([x.from, x.to])} starts before ${before}: stretch the block to ${span([last.from, last.to])}`);
      }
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
  t.at("done", `It returns ${res.length ? res.map(span).join(", ") : "nothing"}`);
  t.result(res);
}
