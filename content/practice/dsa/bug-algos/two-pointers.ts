import type { Tracer } from "@tintelix/dsa";

type In = { nums: number[]; target: number };

/** Two pointers with `lo <= hi`: when lo meets hi the loop goes on, and a number is added to itself. */
export function overlap(t: Tracer, { nums, target }: In) {
  const a = t.array("nums", nums);
  const lo = t.pointer("lo", a, 0);
  const hi = t.pointer("hi", a, nums.length - 1);
  t.set("target", target);
  t.set("sum", null);
  t.at("start", `Sorted numbers; find two that add up to ${target}`);
  while (lo.at <= hi.at) {
    if (lo.at === hi.at) {
      // The picture shows where it goes wrong: one cell, under both pointers.
      a.clearMarks();
      a.mark(lo.at, "bad");
      t.at("bad", `lo and hi both point at position ${lo.at}, yet lo <= hi lets the loop go on`);
    }
    t.count();
    const x = nums[lo.at]!;
    const y = nums[hi.at]!;
    t.set("sum", x + y);
    a.clearMarks();
    a.mark(lo.at, "compare");
    a.mark(hi.at, "compare");
    if (x + y === target) {
      t.at("check", `${x} + ${y} = ${target}: that's the target`);
      a.mark(lo.at, "found");
      a.mark(hi.at, "found");
      t.at("found", `Positions ${lo.at} and ${hi.at} add up to ${target}`);
      return t.result([lo.at, hi.at]);
    }
    if (x + y < target) {
      t.at("check", `${x} + ${y} = ${x + y}: too small`);
      lo.move(1);
      t.at("lo", `Only a bigger left number can help: lo moves right`);
    } else {
      t.at("check", `${x} + ${y} = ${x + y}: too big`);
      hi.move(-1);
      t.at("hi", `${y} is too big even with the smallest number left: hi moves left`);
    }
  }
  a.clearMarks();
  t.at("none", `lo passed hi: no two numbers add up to ${target}`);
  t.result(null);
}
