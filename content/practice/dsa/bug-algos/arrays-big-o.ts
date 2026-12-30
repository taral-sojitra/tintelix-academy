import type { Tracer } from "@tintelix/dsa";

type In = { nums: number[]; k: number };

/** Prefix sums whose second loop runs while i + k < n: it stops one window early. */
export function stopsEarly(t: Tracer, { nums, k }: In) {
  const count = Math.max(0, nums.length - k + 1);
  const a = t.array("nums", nums);
  const prefix = t.array("prefix", [0, ...Array(nums.length).fill(null)]);
  const sums = t.array("sums", Array(count).fill(null));
  const p = [0];
  t.set("sum", null);
  t.at("start", "prefix[i] will hold the sum of the first i numbers");
  for (let i = 0; i < nums.length; i++) {
    t.count();
    p.push(p[i]! + nums[i]!);
    prefix.put(i + 1, p[i + 1]!);
    a.clearMarks();
    prefix.clearMarks();
    a.mark(i, "active");
    prefix.mark(i + 1, "active");
    t.at("build", `prefix[${i + 1}] = ${p[i]} + ${nums[i]} = ${p[i + 1]}`);
  }
  a.clearMarks();
  const out: number[] = [];
  let i = 0;
  for (; i + k < nums.length; i++) {
    t.count();
    const sum = p[i + k]! - p[i]!;
    out.push(sum);
    t.set("sum", sum);
    sums.put(i, sum);
    prefix.clearMarks();
    sums.clearMarks();
    prefix.mark(i + k, "compare");
    prefix.mark(i, "compare");
    sums.mark(i, "found");
    t.at("window", `Window ${i} to ${i + k - 1}: prefix[${i + k}] − prefix[${i}] = ${p[i + k]} − ${p[i]} = ${sum}`);
  }
  prefix.clearMarks();
  sums.clearMarks();
  if (i < count) {
    sums.mark(i, "bad");
    t.at("bad", `i + k = ${i + k} isn't below ${nums.length}, so the loop stops: window ${i} to ${i + k - 1} is never summed`);
  }
  t.at("done", `${plural(out.length, "window")} summed, not ${count}`);
  t.result(out);
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
