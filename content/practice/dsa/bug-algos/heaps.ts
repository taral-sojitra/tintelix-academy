import type { THeap, Tracer } from "@tintelix/dsa";

type In = { nums: number[]; k: number };
const parent = (i: number) => (i - 1) >> 1;
const nth = (k: number) => `${k}${k % 10 === 1 && k % 100 !== 11 ? "st" : k % 10 === 2 && k % 100 !== 12 ? "nd" : k % 10 === 3 && k % 100 !== 13 ? "rd" : "th"}`;

function up(t: Tracer, h: THeap, i: number) {
  while (i > 0) {
    t.count();
    const p = parent(i);
    if ((h.get(i) as number) >= (h.get(p) as number)) break;
    h.swap(i, p);
    h.clearMarks();
    h.mark(p, "active");
    t.at("up", `${h.get(p)} is smaller than its parent ${h.get(i)}: swap them`);
    i = p;
  }
}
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

/** Top k whose skip test is turned round: numbers bigger than the top are skipped, and smaller ones take its place. */
export function skipsBig(t: Tracer, { nums, k }: In) {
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
      up(t, h, h.size - 1);
      continue;
    }
    t.count();
    const top = h.get(0) as number;
    if (x >= top) {
      h.clearMarks();
      if (x > top) {
        a.mark(i, "bad");
        t.at("bad", `${x} is bigger than the top, ${top}, so it belongs among the ${k} biggest: yet it's skipped`);
      }
      t.at("skip", `${x} is skipped`);
      continue;
    }
    a.mark(i, "bad");
    t.at("bad", `${x} is smaller than the top, ${top}, so it can't be among the ${k} biggest: yet it goes in`);
    h.put(0, x);
    h.clearMarks();
    h.mark(0, "active");
    t.at("replace", `${x} takes the top's place`);
    down(t, h, 0);
  }
  a.clearMarks();
  h.clearMarks();
  const full = h.size === k;
  if (full) h.mark(0, "found");
  t.at("done", full ? `It says the top of the heap, ${h.get(0)}, is the ${nth(k)} largest` : `Fewer than ${k} numbers: no answer`);
  t.result(full ? (h.get(0) as number) : null);
}
