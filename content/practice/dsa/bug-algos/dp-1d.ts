import type { Tracer } from "@tintelix/dsa";

type Robber = { houses: number[] };
const cols = (n: number) => Array.from({ length: n }, (_, i) => String(i));

/** House robber whose take adds best[i − 1]: the house next door is counted too, so every house is taken. */
export function nextDoor(t: Tracer, { houses }: Robber) {
  const n = houses.length;
  const tb = t.table("street", ["money", "best"], cols(n));
  houses.forEach((m, i) => tb.put(0, i, m));
  const best: number[] = [];
  t.at("start", n ? "Fill best[i], the most from houses 0 to i, left to right" : "No houses: nothing to take");
  for (let i = 0; i < n; i++) {
    t.count();
    const skip = i >= 1 ? best[i - 1]! : 0;
    const take = (i >= 1 ? best[i - 1]! : 0) + houses[i]!;
    best.push(Math.max(skip, take));
    tb.clearMarks();
    if (i >= 1) tb.mark(1, i - 1, "compare");
    tb.mark(0, i, "compare");
    tb.put(1, i, best[i]!);
    tb.mark(1, i, i >= 1 ? "bad" : "active");
    if (i >= 1) t.at("bad", `take = best[${i - 1}] + ${houses[i]} = ${take}: but best[${i - 1}] can include house ${i - 1}, right next door`);
    t.at("fill", `best[${i}] = the better of skip ${skip} and take ${take}: ${best[i]}`);
  }
  tb.clearMarks();
  const v = n ? best[n - 1]! : 0;
  t.at("done", n ? `It says the most is ${v}: every house added up` : "No houses: 0");
  t.result(v);
}
