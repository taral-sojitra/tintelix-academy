/** Lesson 19's listings, with site markers (LLD §12). The cables arrive as { nodes, edges }; each edge [a, b] joins computers a and b. */
export const listings = {
  relabel: {
    ts: `export function groupsOf({ nodes: n, edges }: { nodes: number; edges: number[][] }): { groups: number; loops: number[][] } { // @start
  const group = Array.from({ length: n }, (_, i) => i);
  const loops: number[][] = [];
  for (const [a, b] of edges) {
    if (group[a] === group[b]) {
      loops.push([a, b]); // @loop
      continue;
    }
    const from = group[b];
    for (let c = 0; c < n; c++) if (group[c] === from) group[c] = group[a]; // @join
  }
  return { groups: new Set(group).size, loops }; // @done
}`,
    py: `def groups_of(cables):  # @start
    n, edges = cables["nodes"], cables["edges"]
    group = list(range(n))
    loops = []
    for a, b in edges:
        if group[a] == group[b]:
            loops.append([a, b])  # @loop
            continue
        old = group[b]
        group = [group[a] if g == old else g for g in group]  # @join
    return {"groups": len(set(group)), "loops": loops}  # @done`,
  },
  plain: {
    ts: `export function groupsOf({ nodes: n, edges }: { nodes: number; edges: number[][] }): { groups: number; loops: number[][] } { // @start
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) x = parent[x];
    return x;
  };
  const loops: number[][] = [];
  for (const [a, b] of edges) {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) {
      loops.push([a, b]); // @loop
      continue;
    }
    parent[ra] = rb; // @join
  }
  return { groups: parent.filter((p, i) => p === i).length, loops }; // @done
}`,
    py: `def groups_of(cables):  # @start
    n, edges = cables["nodes"], cables["edges"]
    parent = list(range(n))

    def find(x):
        while parent[x] != x:
            x = parent[x]
        return x

    loops = []
    for a, b in edges:
        ra, rb = find(a), find(b)
        if ra == rb:
            loops.append([a, b])  # @loop
            continue
        parent[ra] = rb  # @join
    return {"groups": sum(1 for i in range(n) if parent[i] == i), "loops": loops}  # @done`,
  },
  smart: {
    ts: `export function groupsOf({ nodes: n, edges }: { nodes: number; edges: number[][] }): { groups: number; loops: number[][] } { // @start
  const parent = Array.from({ length: n }, (_, i) => i);
  const size = new Array<number>(n).fill(1);
  const find = (x: number): number => {
    let root = x;
    while (parent[root] !== root) root = parent[root];
    while (x !== root) {
      const next = parent[x];
      parent[x] = root; // @changed
      x = next;
    }
    return root;
  };
  const loops: number[][] = [];
  for (const [a, b] of edges) {
    let ra = find(a);
    let rb = find(b);
    if (ra === rb) {
      loops.push([a, b]); // @loop
      continue;
    }
    if (size[ra] < size[rb]) [ra, rb] = [rb, ra];
    parent[rb] = ra; // @join
    size[ra] += size[rb];
  }
  return { groups: parent.filter((p, i) => p === i).length, loops }; // @done
}`,
    py: `def groups_of(cables):  # @start
    n, edges = cables["nodes"], cables["edges"]
    parent = list(range(n))
    size = [1] * n

    def find(x):
        root = x
        while parent[root] != root:
            root = parent[root]
        while x != root:
            nxt = parent[x]
            parent[x] = root  # @changed
            x = nxt
        return root

    loops = []
    for a, b in edges:
        ra, rb = find(a), find(b)
        if ra == rb:
            loops.append([a, b])  # @loop
            continue
        if size[ra] < size[rb]:
            ra, rb = rb, ra
        parent[rb] = ra  # @join
        size[ra] += size[rb]
    return {"groups": sum(1 for i in range(n) if parent[i] == i), "loops": loops}  # @done`,
  },
};
