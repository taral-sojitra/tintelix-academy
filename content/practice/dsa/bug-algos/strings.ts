import type { Tracer } from "@tintelix/dsa";

type In = { s: string; t: string };

/** Letter counts whose second loop adds t's letters instead of taking them away. */
export function addsTwice(t: Tracer, { s, t: other }: In) {
  const a = t.array("s", [...s]);
  const b = t.array("t", [...other]);
  const counts = t.map("counts");
  t.at("start", `Is "${other}" an anagram of "${s}"?`);
  if (s.length !== other.length) {
    t.at("length", `${s.length} letters against ${other.length}: not an anagram`);
    return t.result(false);
  }
  for (let i = 0; i < s.length; i++) {
    t.count();
    const ch = s[i]!;
    counts.put(ch, ((counts.get(ch) as number | null) ?? 0) + 1);
    a.clearMarks();
    counts.clearMarks();
    a.mark(i, "active");
    counts.mark(ch, "active");
    t.at("count", `${ch}: ${counts.get(ch)}`);
  }
  a.clearMarks();
  for (let i = 0; i < other.length; i++) {
    t.count();
    const ch = other[i]!;
    counts.put(ch, ((counts.get(ch) as number | null) ?? 0) + 1);
    b.clearMarks();
    counts.clearMarks();
    b.mark(i, "active");
    counts.mark(ch, "bad");
    t.at("bad", `${ch} from "${other}" adds 1 instead of taking 1 away: ${ch} is now ${counts.get(ch)}`);
  }
  b.clearMarks();
  for (const ch of counts.keys()) {
    t.count();
    counts.clearMarks();
    if (counts.get(ch) !== 0) {
      counts.mark(ch, "bad");
      t.at("check", `${ch} is ${counts.get(ch)}, not 0`);
      t.at("differ", "The letters differ: not an anagram");
      return t.result(false);
    }
    counts.mark(ch, "done");
    t.at("check", `${ch}: 0`);
  }
  t.at("done", "Every count is back to 0: an anagram");
  t.result(true);
}
