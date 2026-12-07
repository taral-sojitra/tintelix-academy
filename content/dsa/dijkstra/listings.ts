/** Lesson 18's listings, with site markers (LLD §12). The town arrives as { nodes, edges }; each edge [a, b, w] is a one-way road from a to b taking w minutes. TypeScript writes its heap out; Python uses heapq, which lesson 14 took apart. */
export const listings = {
  rounds: {
    ts: `export function quickest({ nodes: n, edges }: { nodes: number; edges: number[][] }): number[] | null { // @start
  const best = new Array<number>(n).fill(Infinity);
  if (n) best[0] = 0;
  let settled = false;
  for (let round = 1; round < n; round++) {
    let changed = false;
    for (const [a, b, w] of edges) {
      if (best[a] + w < best[b]) {
        best[b] = best[a] + w; // @better
        changed = true;
      }
    }
    if (!changed) { // @round
      settled = true;
      break;
    }
  }
  // Every round improved: if one more round still does, a loop of roads saves time forever.
  if (!settled) for (const [a, b, w] of edges) if (best[a] + w < best[b]) return null; // @loop
  return best.map((d) => (d === Infinity ? -1 : d)); // @done
}`,
    py: `def quickest(roads):  # @start
    n, edges = roads["nodes"], roads["edges"]
    best = [float("inf")] * n
    if n:
        best[0] = 0
    for _ in range(n - 1):
        changed = False
        for a, b, w in edges:
            if best[a] + w < best[b]:
                best[b] = best[a] + w  # @better
                changed = True
        if not changed:
            break  # @round
    else:
        # Every round improved: if one more round still does, a loop of roads saves time forever.
        for a, b, w in edges:
            if best[a] + w < best[b]:
                return None  # @loop
    return [-1 if d == float("inf") else d for d in best]  # @done`,
  },
  dijkstra: {
    ts: `export function quickest({ nodes: n, edges }: { nodes: number; edges: number[][] }): number[] { // @start
  const out: number[][][] = Array.from({ length: n }, () => []);
  for (const [a, b, w] of edges) out[a].push([b, w]);
  const best = new Array<number>(n).fill(Infinity);
  const settled = new Array<boolean>(n).fill(false);
  const heap: number[][] = []; // [minutes, place], the nearest on top
  const swap = (i: number, j: number) => ([heap[i], heap[j]] = [heap[j], heap[i]]);
  const push = (d: number, p: number) => {
    heap.push([d, p]);
    for (let i = heap.length - 1; i > 0 && heap[i][0] < heap[(i - 1) >> 1][0]; i = (i - 1) >> 1) swap(i, (i - 1) >> 1);
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        let m = i;
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c;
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
  }
  while (heap.length) {
    const [d, p] = pop();
    if (settled[p]) continue; // @skip
    settled[p] = true; // @settle @changed
    for (const [q, w] of out[p]) {
      if (!settled[q] && d + w < best[q]) { // @keep
        best[q] = d + w;
        push(best[q], q); // @push
      }
    }
  }
  return best.map((d) => (d === Infinity ? -1 : d)); // @done
}`,
    py: `def quickest(roads):  # @start
    import heapq
    n, edges = roads["nodes"], roads["edges"]
    out = [[] for _ in range(n)]
    for a, b, w in edges:
        out[a].append((b, w))
    best = [float("inf")] * n
    settled = [False] * n
    heap = []  # (minutes, place), the nearest on top
    if n:
        best[0] = 0
        heap.append((0, 0))
    while heap:
        d, p = heapq.heappop(heap)
        if settled[p]:
            continue  # @skip
        settled[p] = True  # @settle @changed
        for q, w in out[p]:
            if not settled[q] and d + w < best[q]:  # @keep
                best[q] = d + w
                heapq.heappush(heap, (best[q], q))  # @push
    return [-1 if d == float("inf") else d for d in best]  # @done`,
  },
};
