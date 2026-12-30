import type { TGraph, Tracer } from "@tintelix/dsa";

type Graph = { nodes: number; edges: number[][] };
type In = { courses: Graph };

/** Draws the courses: in layers left to right when there's no cycle, round a circle otherwise. */
function draw(t: Tracer, { nodes: n, edges }: Graph): TGraph {
  const layer = Array<number>(n).fill(0);
  let settled = false;
  for (let round = 0; round <= n && !settled; round++) {
    settled = true;
    for (const [a, b] of edges as [number, number][])
      if (layer[b]! < layer[a]! + 1) {
        layer[b] = layer[a]! + 1;
        settled = false;
      }
  }
  const rows = new Map<number, number>();
  const nodes = Array.from({ length: n }, (_, i) => {
    const row = rows.get(layer[i]!) ?? 0;
    rows.set(layer[i]!, row + 1);
    return settled ? { id: String(i), label: String(i), x: layer[i]!, y: row } : { id: String(i), label: String(i) };
  });
  return t.graph("courses", nodes, edges.map(([a, b]) => ({ a: String(a), b: String(b) })), { directed: true });
}

/** Kahn's order returned without its cycle check: courses stuck in a cycle are left out, and the rest passes as an order. */
export function noCycleCheck(t: Tracer, { courses }: In) {
  const { nodes: n, edges } = courses;
  const g = draw(t, courses);
  const order = t.array("order", Array(n).fill(null));
  const ready = t.queue("ready");
  const need = Array<number>(n).fill(0);
  const next: number[][] = Array.from({ length: n }, () => []);
  const edgeOf: number[][] = Array.from({ length: n }, () => []);
  (edges as [number, number][]).forEach(([a, b], i) => {
    need[b]!++;
    next[a]!.push(b);
    edgeOf[a]!.push(i);
  });
  const queue: number[] = [];
  for (let c = 0; c < n; c++) {
    g.sub(String(c), String(need[c]));
    if (need[c] === 0) {
      queue.push(c);
      ready.push(c);
      g.mark(String(c), "compare");
    }
  }
  t.at("start", n ? "Count each course's unmet prerequisites; the ones at 0 are ready" : "No courses");
  let k = 0;
  while (queue.length) {
    t.count();
    const c = queue.shift()!;
    ready.shift();
    order.put(k++, c);
    g.mark(String(c), "done");
    t.at("take", `Take course ${c}`);
    next[c]!.forEach((d, j) => {
      t.count();
      need[d]!--;
      g.sub(String(d), String(need[d]));
      g.markEdge(edgeOf[c]![j]!, "done");
      if (need[d] === 0) {
        queue.push(d);
        ready.push(d);
        g.mark(String(d), "compare");
      }
      t.at("edge", need[d] === 0 ? `Course ${d} needs nothing more: it's ready` : `Course ${d} still needs ${need[d]}`);
    });
  }
  const placed = Array.from({ length: k }, (_, i) => order.get(i) as number);
  if (k < n) {
    for (let c = 0; c < n; c++) if (need[c]! > 0) g.mark(String(c), "bad");
    t.at("bad", `The queue is empty with ${n - k} course${n - k === 1 ? "" : "s"} never taken, yet it returns the ${k} it placed as if they were every course`);
    return t.result(placed);
  }
  t.at("done", "Every course placed, each arrow looked at once");
  t.result(placed);
}
