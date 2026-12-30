import type { TArray, TPointer, Tracer } from "@tintelix/dsa";

type In = { nums: number[]; target: number };

/** Dims every cell outside lo..hi and rings mid. */
function paint(a: TArray, n: number, lo: TPointer, hi: TPointer, mid?: TPointer) {
  a.clearMarks();
  for (let i = 0; i < n; i++) if (i < lo.at || i > hi.at) a.mark(i, "dim");
  if (mid && mid.at >= lo.at && mid.at <= hi.at) a.mark(mid.at, "compare");
}

/** Binary search that moves lo to mid, not past it: once lo and mid meet, the range stops shrinking. */
export function stuck(t: Tracer, { nums, target }: In) {
  const a = t.array("nums", nums);
  const lo = t.pointer("lo", a, 0);
  const hi = t.pointer("hi", a, nums.length - 1);
  const mid = t.pointer("mid", a, -1);
  t.set("target", target);
  t.at("start", `Look for ${target} in ${nums.length} sorted numbers`);
  while (lo.at <= hi.at) {
    t.count();
    mid.to(Math.floor((lo.at + hi.at) / 2));
    const x = nums[mid.at]!;
    paint(a, nums.length, lo, hi, mid);
    if (x === target) {
      t.at("probe", `The middle is ${x}: that's ${target}`);
      a.mark(mid.at, "found");
      t.at("found", `Found ${target} at position ${mid.at}`);
      return t.result(mid.at);
    }
    if (x < target) {
      t.at("probe", `The middle is ${x}, smaller than ${target}`);
      const was = lo.at;
      lo.to(mid.at);
      paint(a, nums.length, lo, hi);
      t.at("bad", was === mid.at ? `lo is already at ${x}: it stays put, and the range is the same as before` : `lo moves to ${x} itself, not past it, so ${x} stays in the range`);
    } else {
      t.at("probe", `The middle is ${x}, bigger than ${target}`);
      hi.to(mid.at - 1);
      paint(a, nums.length, lo, hi);
      t.at("hi", `${target} can only be left of ${x}: hi moves before it`);
    }
    mid.to(-1);
  }
  t.at("none", `The range is empty: ${target} isn't here`);
  t.result(-1);
}
