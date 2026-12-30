import type { Tracer } from "@tintelix/dsa";

type In = { nums: number[]; target: number };

/** One-pass Two Sum that stores what each number needs instead of the number: no partner is ever found. */
export function storesNeed(t: Tracer, { nums, target }: In) {
  const a = t.array("nums", nums);
  const seen = t.map("seen");
  const i = t.pointer("i", a, 0);
  t.set("target", target);
  t.set("need", null);
  t.at("start", nums.length ? `${nums.length} numbers; find two that add up to ${target}` : "No numbers at all");
  for (; i.at < nums.length; i.move(1)) {
    t.count();
    const x = nums[i.at]!;
    const need = target - x;
    t.set("need", need);
    a.clearMarks();
    seen.clearMarks();
    a.mark(i.at, "active");
    if (seen.has(String(need))) {
      const j = seen.get(String(need)) as number;
      seen.mark(String(need), "found");
      a.mark(j, "found");
      a.mark(i.at, "found");
      t.at("look", `Need ${target} − ${x} = ${need}: it's in the map, from position ${j}`);
      t.at("found", `Positions ${j} and ${i.at} add up to ${target}`);
      return t.result([j, i.at]);
    }
    t.at("look", `Need ${target} − ${x} = ${need}: not in the map`);
    seen.put(String(need), i.at);
    seen.mark(String(need), "bad");
    t.at("bad", `It remembers ${need}, the number it needs, not the ${x} it saw: a later ${need} can't find this ${x}`);
  }
  a.clearMarks();
  seen.clearMarks();
  t.at("none", `No partner was ever found: it says no two numbers add up to ${target}`);
  t.result(null);
}
