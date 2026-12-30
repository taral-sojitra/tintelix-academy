import type { TGraph, Tracer } from "@tintelix/dsa";

type Graph = { nodes: number; edges: number[][] };
type In = { roads: Graph };
const show = (d: number) => (d === Infinity ? "∞" : d < 0 ? `−${-d}` : String(d));
const answer = (best: number[]) => best.map((d) => (d === Infinity ? -1 : d));

/** Draws the town: places in columns by how many roads they are from place 0, each with its best time so far on its corner. */
function draw(t: Tracer, { nodes: n, edges }: Graph): TGraph {
  const hops = Array<number>(n).fill(Infinity);
  if (n) hops[0] = 0;
  for (const q = n ? [0] : []; q.length; ) {
    const p = q.shift()!;
    for (const [a, b] of edges as [number, number][])
      if (a === p && hops[b] === Infinity) {
        hops[b] = hops[p]! + 1;
        q.push(b);
      }
  }
  const last = Math.max(0, ...hops.filter((h) => h !== Infinity)) + 1;
  const rows = new Map<number, number>();
  const nodes = Array.from({ length: n }, (_, i) => {
    const x = hops[i] === Infinity ? last : hops[i]!;
    const y = rows.get(x) ?? 0;
    rows.set(x, y + 1);
    return { id: String(i), label: String(i), x, y };
  });
  const g = t.graph("town", nodes, edges.map(([a, b, w]) => ({ a: String(a), b: String(b), w })), { directed: true });
  for (let i = 0; i < n; i++) g.sub(String(i), i === 0 ? "0" : "∞");
  return g;
}

/** Dijkstra that compares the road alone with the best time: a short last road can replace a quicker route with a slower one. */
export function roadAlone(t: Tracer, { roads }: In) {
  const { nodes: n, edges } = roads;
  const g = draw(t, roads);
  const out: [number, number, number][][] = Array.from({ length: n }, () => []);
  (edges as [number, number, number][]).forEach(([a, b, w], i) => out[a]!.push([b, w, i]));
  const best = Array<number>(n).fill(Infinity);
  const via = Array<number>(n).fill(-1);
  const settled = Array<boolean>(n).fill(false);
  const heap = t.heap("nearest");
  const items: [number, number][] = [];
  const swap = (i: number, j: number) => {
    t.count();
    [items[i], items[j]] = [items[j]!, items[i]!];
    heap.swap(i, j);
  };
  const push = (d: number, p: number) => {
    items.push([d, p]);
    heap.push(d, `to ${p}`);
    for (let i = items.length - 1; i > 0 && items[i]![0] < items[(i - 1) >> 1]![0]; i = (i - 1) >> 1) swap(i, (i - 1) >> 1);
  };
  const pop = (): [number, number] => {
    const top = items[0]!;
    const last = items.pop()!;
    heap.removeLast();
    if (items.length) {
      items[0] = last;
      heap.put(0, last[0], `to ${last[1]}`);
      for (let i = 0; ; ) {
        let m = i;
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < items.length && items[c]![0] < items[m]![0]) m = c;
        if (m === i) break;
        swap(i, m);
        i = m;
      }
    }
    return top;
  };
  if (n) {
    best[0] = 0;
    push(0, 0);
    g.mark("0", "compare");
  }
  t.at("start", n ? "Place 0 is 0 minutes away: it goes in the heap" : "No places");
  while (items.length) {
    t.count();
    const [d, p] = pop();
    if (settled[p]) {
      t.at("skip", `${show(d)} to place ${p} is an old offer: ${p} has settled`);
      continue;
    }
    settled[p] = true;
    g.mark(String(p), "active");
    t.at("settle", `Place ${p} is the nearest left: it settles at ${show(d)} minutes`);
    for (const [q, w, i] of out[p]!) {
      t.count();
      if (!settled[q] && w < best[q]!) {
        const had = best[q]!;
        best[q] = d + w;
        if (via[q]! >= 0) g.markEdge(via[q]!, null);
        via[q] = i;
        g.markEdge(i, "done");
        g.sub(String(q), show(best[q]!));
        g.mark(String(q), d + w < had ? "compare" : "bad");
        push(best[q]!, q);
        if (d + w < had) t.at("push", `Through ${p}, place ${q} is ${show(best[q]!)} minutes away: offer it to the heap`);
        else t.at("bad", `The road alone, ${w}, beats ${show(had)}, so place ${q} takes ${show(d)} + ${w} = ${show(d + w)}: slower than the ${show(had)} it had`);
      } else {
        g.markEdge(i, "dim");
        t.at("keep", settled[q] ? `Place ${q} has already settled: leave it` : `The road, ${w}, doesn't beat ${show(best[q]!)}: leave place ${q}`);
      }
    }
    g.mark(String(p), "done");
  }
  t.at("done", "The heap is empty: it returns each place's last best time");
  t.result(answer(best));
}
