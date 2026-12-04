import type { THeap, Tracer } from "@tintelix/dsa";

type In = { nums: number[]; k: number };
const parent = (i: number) => (i - 1) >> 1;
/** 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st… */
const nth = (k: number) => `${k}${k % 10 === 1 && k % 100 !== 11 ? "st" : k % 10 === 2 && k % 100 !== 12 ? "nd" : k % 10 === 3 && k % 100 !== 13 ? "rd" : "th"}`;

/** Bubble the value at i up while it's smaller than its parent; each comparison is a step, each swap a frame. */
function up(t: Tracer, h: THeap, i: number, show: boolean) {
  while (i > 0) {
    t.count();
    const p = parent(i);
    if ((h.get(i) as number) >= (h.get(p) as number)) break;
    h.swap(i, p);
    if (show) {
      h.clearMarks();
      h.mark(p, "active");
      t.at("up", `${h.get(p)} is smaller than its parent ${h.get(i)}: swap them`);
    }
    i = p;
  }
}

/** Sink the value at i past its smaller child until neither child is smaller. */
function down(t: Tracer, h: THeap, i: number) {
  for (;;) {
    const l = 2 * i + 1;
    const r = l + 1;
    let m = i;
    if (l < h.size) {
      t.count();
      if ((h.get(l) as number) < (h.get(m) as number)) m = l;
    }
    if (r < h.size) {
      t.count();
      if ((h.get(r) as number) < (h.get(m) as number)) m = r;
    }
    if (m === i) return;
    h.swap(i, m);
    h.clearMarks();
    h.mark(m, "active");
    t.at("down", `${h.get(m)} is bigger than its smaller child ${h.get(i)}: swap them`);
    i = m;
  }
}

/** Push every number: add it at the end, then bubble it up. */
export function heapPush(t: Tracer, { nums }: In) {
  const h = t.heap("heap");
  t.at("start", nums.length ? "Push the numbers one at a time" : "No numbers to push");
  for (const x of nums) {
    h.push(x);
    h.clearMarks();
    h.mark(h.size - 1, "active");
    t.at("push", `Add ${x} at the end`);
    up(t, h, h.size - 1, true);
  }
  h.clearMarks();
  const out = Array.from({ length: h.size }, (_, i) => h.get(i) as number);
  t.at("done", nums.length ? `Built: the smallest, ${out[0]}, is on top` : "An empty heap");
  t.result(out);
}

/** Pop everything: take the root, move the last value to the top, sink it. The pops come out smallest first. */
export function heapPop(t: Tracer, { nums }: In) {
  const h = t.heap("heap");
  for (const x of nums) {
    h.push(x);
    up(t, h, h.size - 1, false);
  }
  const out = t.array("popped", Array(nums.length).fill(null));
  t.at("start", nums.length ? `A heap of ${nums.length}: pop until it's empty` : "An empty heap: nothing to pop");
  for (let k = 0; h.size; k++) {
    const top = h.get(0) as number;
    const last = h.removeLast() as number;
    if (h.size) h.put(0, last);
    out.put(k, top);
    out.clearMarks();
    out.mark(k, "found");
    h.clearMarks();
    if (h.size) h.mark(0, "active");
    t.at("take", h.size ? `Take ${top}; move the last value, ${last}, to the top` : `Take ${top}: the heap is empty`);
    if (h.size) down(t, h, 0);
  }
  out.clearMarks();
  t.at("done", "Every pop gave the smallest left: they come out sorted");
  t.result(Array.from({ length: nums.length }, (_, i) => out.get(i) as number));
}

/** Kth largest the slow way: scan for the biggest number left, k times. */
export function scanMax(t: Tracer, { nums, k }: In) {
  const a = t.array("nums", nums);
  t.set("k", k);
  t.at("start", k > nums.length ? `Only ${nums.length} numbers: there's no ${nth(k)} largest` : `Find the biggest ${k} times`);
  if (k > nums.length) {
    t.at("done", "No answer");
    return t.result(null);
  }
  const taken = Array<boolean>(nums.length).fill(false);
  let best = -1;
  for (let pass = 0; pass < k; pass++) {
    best = -1;
    for (let i = 0; i < nums.length; i++) {
      if (taken[i]) continue;
      t.count();
      if (best < 0 || nums[i]! > nums[best]!) best = i;
      a.clearMarks();
      taken.forEach((x, j) => x && a.mark(j, "dim"));
      a.mark(i, "compare");
      a.mark(best, "found");
      t.at("scan", `Pass ${pass + 1}: the biggest so far is ${nums[best]}`);
    }
    taken[best] = true;
    t.at("take", `Pass ${pass + 1} found ${nums[best]}`);
  }
  a.clearMarks();
  a.mark(best, "found");
  t.at("done", `The ${nth(k)} largest is ${nums[best]}`);
  t.result(nums[best]!);
}

/** Kth largest with a min-heap of size k: it holds the k biggest so far, and its top is the smallest of them. */
export function topK(t: Tracer, { nums, k }: In) {
  const a = t.array("nums", nums);
  const h = t.heap("heap");
  t.set("k", k);
  t.at("start", `Keep the ${k} biggest numbers seen so far in a heap`);
  for (let i = 0; i < nums.length; i++) {
    const x = nums[i]!;
    a.clearMarks();
    a.mark(i, "active");
    if (h.size < k) {
      h.push(x);
      h.clearMarks();
      h.mark(h.size - 1, "active");
      t.at("push", `${x}: the heap isn't full yet, so it goes in`);
      up(t, h, h.size - 1, true);
      continue;
    }
    t.count();
    if (x <= (h.get(0) as number)) {
      h.clearMarks();
      t.at("skip", `${x} isn't bigger than the top, ${h.get(0)}: it can't be among the ${k} biggest`);
      continue;
    }
    const old = h.get(0);
    h.put(0, x);
    h.clearMarks();
    h.mark(0, "active");
    t.at("replace", `${x} beats the top, ${old}: it takes its place`);
    down(t, h, 0);
  }
  a.clearMarks();
  h.clearMarks();
  const full = h.size === k;
  if (full) h.mark(0, "found");
  t.at("done", full ? `The top of the heap, ${h.get(0)}, is the ${nth(k)} largest` : `Fewer than ${k} numbers: no answer`);
  t.result(full ? (h.get(0) as number) : null);
}
