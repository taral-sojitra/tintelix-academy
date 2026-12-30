import type { TList, Tracer } from "@tintelix/dsa";

type In = { nums: number[]; pos: number };
const id = (i: number) => `n${i}`;
function build(t: Tracer, { nums }: In): TList {
  const l = t.list("list");
  nums.forEach((x, i) => l.add(id(i), x));
  nums.forEach((_, i) => l.link(id(i), i + 1 < nums.length ? id(i + 1) : null));
  l.head(nums.length ? id(0) : null);
  return l;
}

/** Reverse in place that steps on with curr.next after flipping it: curr walks back to where it came from. */
export function followsFlipped(t: Tracer, input: In) {
  const { nums } = input;
  const l = build(t, input);
  // Where each node's arrow points, as the run rewires them.
  const next = nums.map((_, i) => (i + 1 < nums.length ? i + 1 : null));
  let prev: number | null = null;
  let curr: number | null = nums.length ? 0 : null;
  l.tag("curr", curr === null ? null : id(curr));
  t.set("prev", "null");
  t.at("start", nums.length ? "prev starts as null; curr starts at the head" : "An empty list is its own reverse");
  while (curr !== null) {
    t.count();
    const saved: number | null = next[curr]!;
    l.tag("next", saved === null ? null : id(saved));
    t.at("save", `Save curr's next (${saved === null ? "null" : nums[saved]}) before the arrow moves`);
    next[curr] = prev;
    l.link(id(curr), prev === null ? null : id(prev));
    l.mark(id(curr), "done");
    t.at("flip", `${nums[curr]} now points back to ${prev === null ? "null" : nums[prev]}`);
    prev = curr;
    curr = next[curr]!;
    l.tag("prev", id(prev));
    l.tag("curr", curr === null ? null : id(curr));
    l.tag("next", null);
    t.set("prev", nums[prev]!);
    t.at("bad", `curr follows curr.next, but that arrow was just flipped: curr goes to ${curr === null ? "null" : nums[curr]}, not ${saved === null ? "null" : nums[saved]}`);
  }
  l.head(prev === null ? null : id(prev));
  l.tag("prev", null);
  const out: number[] = [];
  for (let n = prev; n !== null; n = next[n]!) out.push(nums[n]!);
  t.at("done", `The list now starts at ${prev === null ? "null" : nums[prev]}: ${out.length} of ${nums.length} numbers are left on it`);
  t.result(out);
}
