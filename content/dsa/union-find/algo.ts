import type { Tracer } from "@tintelix/dsa";

type Graph = { nodes: number; edges: number[][] };
type In = { cables: Graph };
type Out = { groups: number; loops: number[][] };

const s = (k: number, word: string) => `${k} ${word}${k === 1 ? "" : "s"}`;
const summary = (r: Out) => `${s(r.groups, "group")} left, ${s(r.loops.length, "cable")} closing a loop`;

/** The cables, one cell each; the one being read is active, joins turn green and loops red. */
function cableRow(t: Tracer, edges: number[][]) {
  return t.array("cables", edges.map(([a, b]) => `${a}-${b}`));
}

/** The slow way: label every computer with its group; joining two groups relabels one of them, checking all n computers. */
export function relabel(t: Tracer, { cables }: In) {
  const { nodes: n, edges } = cables;
  const row = cableRow(t, edges);
  const label = t.array("group", Array.from({ length: n }, (_, i) => i));
  const group = Array.from({ length: n }, (_, i) => i);
  const loops: number[][] = [];
  t.at("start", n ? "Every computer starts in a group of its own, labelled with its number" : "No computers");
  edges.forEach(([a, b], i) => {
    t.count();
    label.clearMarks();
    if (group[a!] === group[b!]) {
      loops.push([a!, b!]);
      row.mark(i, "bad");
      t.at("loop", `Cable ${a}-${b}: both are in group ${group[a!]} already, so it closes a loop`);
      return;
    }
    const from = group[b!]!;
    const to = group[a!]!;
    let moved = 0;
    for (let c = 0; c < n; c++) {
      t.count();
      if (group[c] === from) {
        group[c] = to;
        label.put(c, to);
        label.mark(c, "active");
        moved++;
      }
    }
    row.mark(i, "done");
    t.at("join", `Cable ${a}-${b}: relabel ${s(moved, "computer")} from group ${from} to ${to}, checking all ${n}`);
  });
  label.clearMarks();
  const out = { groups: new Set(group).size, loops };
  t.at("done", summary(out));
  t.result(out);
}

/** Union-find. `smart` adds the two tricks: the smaller tree goes under the bigger root, and every walk up points the nodes it passed straight at the root. */
function unionFind(t: Tracer, { nodes: n, edges }: Graph, smart: boolean) {
  const row = cableRow(t, edges);
  const f = t.forest("groups", n);
  const parent = Array.from({ length: n }, (_, i) => i);
  const size = Array<number>(n).fill(1);
  if (smart) for (let i = 0; i < n; i++) f.sub(String(i), "size 1");
  const flat: number[] = [];
  const find = (x: number) => {
    let root = x;
    t.count();
    while (parent[root] !== root) {
      t.count();
      root = parent[root]!;
    }
    while (smart && parent[x] !== root && x !== root) {
      t.count();
      const next = parent[x]!;
      parent[x] = root;
      f.link(String(x), String(root));
      flat.push(x);
      x = next;
    }
    return root;
  };
  const loops: number[][] = [];
  t.at("start", n ? "Every computer is a root: a group of one" : "No computers");
  edges.forEach(([a, b], i) => {
    f.clearMarks();
    f.mark(String(a), "active");
    f.mark(String(b), "active");
    flat.length = 0;
    const ra = find(a!);
    const rb = find(b!);
    const squash = flat.length ? `; ${flat.join(" and ")} now point${flat.length === 1 ? "s" : ""} straight at ${ra}` : "";
    if (ra === rb) {
      loops.push([a!, b!]);
      row.mark(i, "bad");
      t.at("loop", `Cable ${a}-${b}: both lead up to root ${ra}, so it closes a loop${squash}`);
      return;
    }
    const [top, under] = smart && size[rb]! > size[ra]! ? [rb, ra] : smart ? [ra, rb] : [rb, ra];
    parent[under] = top;
    size[top]! += size[under]!;
    f.link(String(under), String(top));
    if (smart) {
      f.sub(String(top), `size ${size[top]}`);
      f.sub(String(under), null);
    }
    row.mark(i, "done");
    t.at("join", `Cable ${a}-${b}: root ${under} goes under root ${top}${smart ? (size[top]! - size[under]! === size[under]! ? " (a tie: either way round)" : " (the smaller group goes under the bigger)") : ""}${squash}`);
  });
  f.clearMarks();
  const out = { groups: parent.filter((p, i) => p === i).length, loops };
  t.at("done", summary(out));
  t.result(out);
}

/** Union-find without the tricks: a's root always goes under b's. */
export function plainUnion(t: Tracer, { cables }: In) {
  unionFind(t, cables, false);
}

/** Union-find by size, with path compression. */
export function smartUnion(t: Tracer, { cables }: In) {
  unionFind(t, cables, true);
}
