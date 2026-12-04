import type { TGraph, Tracer } from "@tintelix/dsa";

type In = { begin: string; end: string; words: string[] };

/** One letter different, same length: the edge between two words. */
const oneApart = (a: string, b: string) => a.length === b.length && [...a].filter((c, i) => c !== b[i]).length === 1;

/** The words as a graph: the begin word plus the list, an edge between words one letter apart, in columns by how many changes they are from the begin word. */
function draw(t: Tracer, { begin, words }: In): { g: TGraph; nodes: string[] } {
  const nodes = [begin, ...words.filter((w) => w !== begin)];
  const hops = new Map<string, number>([[begin, 0]]);
  for (const q = [begin]; q.length; ) {
    const w = q.shift()!;
    for (const x of nodes)
      if (!hops.has(x) && oneApart(w, x)) {
        hops.set(x, hops.get(w)! + 1);
        q.push(x);
      }
  }
  const last = Math.max(0, ...hops.values()) + 1;
  const rows = new Map<number, number>();
  const placed = nodes.map((w) => {
    const x = hops.get(w) ?? last;
    const y = rows.get(x) ?? 0;
    rows.set(x, y + 1);
    return { id: w, label: w, x, y };
  });
  const edges: { a: string; b: string }[] = [];
  nodes.forEach((a, i) => nodes.slice(i + 1).forEach((b) => oneApart(a, b) && edges.push({ a, b })));
  return { g: t.graph("words", placed, edges, { directed: false }), nodes };
}

/** The brute force: walk every ladder from the begin word without repeating a word, and keep the shortest that reaches the end. */
export function everyLadder(t: Tracer, input: In) {
  const { begin, end, words } = input;
  const { g } = draw(t, input);
  const path = [begin];
  let best = 0;
  g.mark(begin, "active");
  t.set("shortest", "none yet");
  t.at("start", `Try every ladder from ${begin}, one letter at a time`);
  const walk = (w: string) => {
    if (w === end) {
      if (!best || path.length < best) best = path.length;
      t.set("shortest", best);
      g.mark(w, "found");
      t.at("ladder", `${path.join(" → ")}: ${path.length} words${path.length === best ? ", the shortest so far" : ""}`);
      g.mark(w, "active");
      return;
    }
    for (const next of words) {
      t.count();
      if (!path.includes(next) && oneApart(w, next)) {
        path.push(next);
        g.mark(next, "active");
        t.at("try", `${path.join(" → ")}`);
        walk(next);
        path.pop();
        g.mark(next, null);
      }
    }
  };
  walk(begin);
  t.at("done", best ? `Every ladder tried: the shortest has ${best} words` : `No ladder reaches ${end}: 0`);
  t.result(best);
}

/** Breadth first, level by level. With `seen`, a word joins the queue once; without it (the bug), words keep coming back. */
function bfs(t: Tracer, input: In, remember: boolean) {
  const { begin, end, words } = input;
  const { g } = draw(t, input);
  const queue = t.queue("queue");
  const items: [string, number][] = [[begin, 1]];
  const seen = new Set([begin]);
  const times = new Map<string, number>([[begin, 1]]);
  queue.push(begin);
  g.mark(begin, "compare");
  g.sub(begin, remember ? "1" : "×1");
  t.at("start", remember ? `${begin} is word 1: it starts the queue, and the seen set` : `${begin} is word 1: it starts the queue`);
  while (items.length) {
    t.count();
    const [w, n] = items.shift()!;
    queue.shift();
    g.mark(w, "active");
    if (w === end) {
      g.mark(w, "found");
      t.at("found", `${w} comes off the queue: it's the end word, ${n} words from ${begin}`);
      return t.result(n);
    }
    t.at("pop", `${w} comes off the queue (word ${n})`);
    const added: string[] = [];
    for (const next of words) {
      t.count();
      if (oneApart(w, next) && (!remember || !seen.has(next))) {
        seen.add(next);
        items.push([next, n + 1]);
        queue.push(next);
        added.push(next);
        times.set(next, (times.get(next) ?? 0) + 1);
        g.mark(next, "compare");
        g.sub(next, remember ? String(n + 1) : `×${times.get(next)}`);
      }
    }
    g.mark(w, "done");
    const named = added.length > 1 ? `${added.slice(0, -1).join(", ")} and ${added.at(-1)}` : added[0];
    t.at("push", added.length ? `From ${w}: ${named} join${added.length === 1 ? "s" : ""} the queue (${items.length} waiting)` : `From ${w}: nothing new joins the queue`);
  }
  t.at("none", `The queue is empty and ${end} never came off it: 0`);
  t.result(0);
}

/** The first version: breadth first with no seen set. When the end can't be reached, it never stops. */
export function noSeen(t: Tracer, input: In) {
  bfs(t, input, false);
}

/** The fix: a seen set, so each word joins the queue once. */
export function withSeen(t: Tracer, input: In) {
  bfs(t, input, true);
}
