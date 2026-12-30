import type { Tracer } from "@tintelix/dsa";

type In = { s: string; k: number };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const repeats = (w: string) => new Set(w).size < w.length;

/** Grow and shrink with `if` in place of `while`: one letter leaves per repeat, so a repeat can stay inside. */
export function shrinksOnce(t: Tracer, { s }: In) {
  const a = t.array("s", [...s]);
  const win = t.map("window");
  const left = t.pointer("left", a, 0);
  const right = t.pointer("right", a, 0);
  const paint = (to: number) => {
    a.clearMarks();
    for (let i = left.at; i <= to; i++) a.mark(i, "active");
  };
  let best = 0;
  t.set("best", 0);
  t.at("start", s.length ? "The window starts empty at the left" : "No letters at all");
  for (; right.at < s.length; right.move(1)) {
    const ch = s[right.at]!;
    if (win.has(ch)) {
      t.count();
      const out = s[left.at]!;
      win.remove(out);
      left.move(1);
      paint(right.at - 1);
      a.mark(right.at, "bad");
      t.at("bad", `${ch} is already inside: drop ${out} from the left, once, whether or not that removes the other ${ch}`);
    }
    t.count();
    win.put(ch, right.at);
    best = Math.max(best, right.at - left.at + 1);
    t.set("best", best);
    paint(right.at);
    const w = s.slice(left.at, right.at + 1);
    t.at("grow", repeats(w) ? `Add ${ch}: "${w}" repeats a letter, yet it counts as ${plural(w.length, "letter")}` : `Add ${ch}: "${w}" has no repeats`);
  }
  a.clearMarks();
  t.at("done", `It says the longest run with no repeats has ${plural(best, "letter")}`);
  t.result(best);
}
