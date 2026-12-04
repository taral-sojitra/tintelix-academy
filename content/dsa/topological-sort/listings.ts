/** Lesson 17's listings, with site markers (LLD §12). The graph arrives as { nodes, edges }; each edge [a, b] means a before b. */
export const listings = {
  scan: {
    ts: `export function findOrder({ nodes: n, edges }: { nodes: number; edges: number[][] }): number[] { // @start
  const taken = new Array<boolean>(n).fill(false);
  const order: number[] = [];
  while (order.length < n) {
    let next = -1;
    for (let c = 0; c < n && next < 0; c++) {
      if (!taken[c] && edges.every(([a, b]) => b !== c || taken[a])) next = c;
    }
    if (next < 0) return []; // @stuck
    taken[next] = true;
    order.push(next); // @take
  }
  return order; // @done
}`,
    py: `def find_order(graph):  # @start
    n, edges = graph["nodes"], graph["edges"]
    taken = [False] * n
    order = []
    while len(order) < n:
        nxt = next((c for c in range(n) if not taken[c] and all(b != c or taken[a] for a, b in edges)), -1)
        if nxt < 0:
            return []  # @stuck
        taken[nxt] = True
        order.append(nxt)  # @take
    return order  # @done`,
  },
  kahn: {
    ts: `export function findOrder({ nodes: n, edges }: { nodes: number; edges: number[][] }): number[] { // @start
  const need = new Array<number>(n).fill(0);
  const unlocks: number[][] = Array.from({ length: n }, () => []);
  for (const [a, b] of edges) {
    need[b]++;
    unlocks[a].push(b);
  }
  const queue = need.flatMap((k, c) => (k === 0 ? [c] : []));
  const order: number[] = [];
  while (queue.length) {
    const c = queue.shift()!;
    order.push(c); // @take
    for (const d of unlocks[c]) {
      if (--need[d] === 0) queue.push(d); // @edge @changed
    }
  }
  return order.length === n ? order : []; // @done @cycle
}`,
    py: `def find_order(graph):  # @start
    from collections import deque
    n, edges = graph["nodes"], graph["edges"]
    need = [0] * n
    unlocks = [[] for _ in range(n)]
    for a, b in edges:
        need[b] += 1
        unlocks[a].append(b)
    queue = deque(c for c in range(n) if need[c] == 0)
    order = []
    while queue:
        c = queue.popleft()
        order.append(c)  # @take
        for d in unlocks[c]:
            need[d] -= 1
            if need[d] == 0:  # @edge @changed
                queue.append(d)
    return order if len(order) == n else []  # @done @cycle`,
  },
};
