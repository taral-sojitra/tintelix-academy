import type { Tracer } from "@tintelix/dsa";

type Graph = { nodes: number; edges: number[][] };
type In = { cables: Graph };
type Out = { groups: number; loops: number[][] };
const s = (k: number, word: string) => `${k} ${word}${k === 1 ? "" : "s"}`;
const summary = (r: Out) => `${s(r.groups, "group")} left, ${s(r.loops.length, "cable")} closing a loop`;

/** Union-find that links the cable's end b under the bigger root, not b's root: whole groups fail to join. */
export function linksNode(t: Tracer, { cables }: In) {
  const { nodes: n, edges } = cables;
  const row = t.array("cables", edges.map(([a, b]) => `${a}-${b}`));
  const f = t.forest("groups", n);
  const parent = Array.from({ length: n }, (_, i) => i);
  const size = Array<number>(n).fill(1);
  for (let i = 0; i < n; i++) f.sub(String(i), "size 1");
  const flat: number[] = [];
  const find = (x: number) => {
    let root = x;
    t.count();
    while (parent[root] !== root) {
      t.count();
      root = parent[root]!;
    }
    while (parent[x] !== root && x !== root) {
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
    let ra = find(a!);
    let rb = find(b!);
    if (ra === rb) {
      loops.push([a!, b!]);
      row.mark(i, "bad");
      t.at("loop", `Cable ${a}-${b}: both lead up to root ${ra}, so it closes a loop`);
      return;
    }
    if (size[ra]! < size[rb]!) [ra, rb] = [rb, ra];
    if (b !== ra) {
      parent[b!] = ra;
      f.link(String(b), String(ra));
    }
    size[ra]! += size[rb]!;
    f.sub(String(ra), `size ${size[ra]}`);
    if (b === rb) {
      f.sub(String(rb), null);
      row.mark(i, "done");
      t.at("join", `Cable ${a}-${b}: root ${rb} goes under root ${ra}`);
    } else {
      f.mark(String(rb), "bad");
      row.mark(i, "bad");
      t.at("bad", b === ra ? `Cable ${a}-${b}: ${b} is linked under its own root, ${ra}, so nothing joins: ${rb} is still a root of its own` : `Cable ${a}-${b}: ${b} is linked under root ${ra}, but ${b}'s root, ${rb}, stays a root of its own: the groups don't join`);
    }
  });
  f.clearMarks();
  const out = { groups: parent.filter((p, i) => p === i).length, loops };
  t.at("done", `It counts ${summary(out)}`);
  t.result(out);
}
