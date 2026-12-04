import type { Tracer, TTree } from "@tintelix/dsa";

type In = { tree: (number | null)[] };
type Node = { id: string; val: number; left: Node | null; right: Node | null };

/** Builds the tree from LeetCode's level order: each node that isn't null takes the next two values as its children. */
function build(t: Tracer, values: (number | null)[]): { tree: TTree; root: Node | null; count: number } {
  const tree = t.tree("tree");
  const nodes = values.map((v, i): Node | null => (v === null ? null : { id: `t${i}`, val: v, left: null, right: null }));
  let next = 1;
  for (const n of nodes) {
    if (!n) continue;
    n.left = nodes[next++] ?? null;
    n.right = nodes[next++] ?? null;
  }
  const root = nodes[0] ?? null;
  if (root) tree.node(root.id, String(root.val));
  // Level order again, so a parent always exists before its children.
  for (const n of nodes) {
    if (!n) continue;
    if (n.left) tree.node(n.left.id, String(n.left.val), n.id, "left");
    if (n.right) tree.node(n.right.id, String(n.right.val), n.id, "right");
  }
  return { tree, root, count: nodes.filter(Boolean).length };
}

/** One depth-first walk; `when` says where the visit goes: before (pre), between (in) or after (post) the subtrees. */
function walk(t: Tracer, { tree: values }: In, when: "pre" | "in" | "post") {
  const { tree, root, count } = build(t, values);
  const order = t.array("order", Array(count).fill(null));
  let k = 0;
  const names = { pre: "Preorder: node, left, right", in: "Inorder: left, node, right", post: "Postorder: left, right, node" };
  t.at("start", root ? names[when] : "An empty tree: nothing to visit");
  const visit = (n: Node) => {
    t.count();
    tree.mark(n.id, "done");
    order.put(k, n.val);
    order.clearMarks();
    order.mark(k++, "found");
    t.at("visit", `Visit ${n.val}`);
  };
  const go = (n: Node) => {
    tree.mark(n.id, "active");
    t.at("enter", `Reach ${n.val}`);
    if (when === "pre") visit(n);
    if (n.left) {
      if (when !== "pre") tree.mark(n.id, "compare");
      go(n.left);
    }
    if (when === "in") visit(n);
    if (n.right) {
      if (when === "post") tree.mark(n.id, "compare");
      go(n.right);
    }
    if (when === "post") visit(n);
  };
  if (root) go(root);
  order.clearMarks();
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(order.get(i) as number);
  t.at("done", root ? `Every node visited once: ${out.join(" ")}` : "Nothing to visit");
  t.result(out);
}

export const preorder = (t: Tracer, input: In) => walk(t, input, "pre");
export const inorder = (t: Tracer, input: In) => walk(t, input, "in");
export const postorder = (t: Tracer, input: In) => walk(t, input, "post");

/** Level order the slow way: one walk from the root per depth, collecting that depth's nodes. */
export function byDepth(t: Tracer, { tree: values }: In) {
  const { tree, root, count } = build(t, values);
  const order = t.array("order", Array(count).fill(null));
  const collected: Node[] = [];
  t.set("depth", 0);
  t.at("start", root ? "Collect depth 0, then depth 1, and so on, starting at the root each time" : "An empty tree: nothing to visit");
  const collect = (n: Node | null, depth: number, want: number): boolean => {
    if (!n || depth > want) return false;
    t.count();
    if (depth === want) {
      order.put(collected.length, n.val);
      order.clearMarks();
      order.mark(collected.length, "found");
      collected.push(n);
      tree.mark(n.id, "found");
      t.at("look", `${n.val} is at depth ${want}: collect it`);
      return true;
    }
    tree.mark(n.id, "compare");
    t.at("look", `${n.val} is at depth ${depth}, above ${want}: go down`);
    const a = collect(n.left, depth + 1, want);
    const b = collect(n.right, depth + 1, want);
    return a || b;
  };
  for (let d = 0; root; d++) {
    tree.clearMarks();
    for (const n of collected) tree.mark(n.id, "done");
    t.set("depth", d);
    t.at("pass", `Walk from the root again, for depth ${d}`);
    if (!collect(root, 0, d)) break;
  }
  tree.clearMarks();
  for (const n of collected) tree.mark(n.id, "done");
  order.clearMarks();
  t.at("done", root ? "A pass found nothing: every level is collected" : "Nothing to visit");
  t.result(collected.map((n) => n.val));
}

/** Level order with a queue: take the front node, visit it, put its children at the back. */
export function levelOrder(t: Tracer, { tree: values }: In) {
  const { tree, root, count } = build(t, values);
  const order = t.array("order", Array(count).fill(null));
  const q = t.queue("queue");
  const waiting: Node[] = [];
  if (root) {
    waiting.push(root);
    q.push(root.val);
    tree.mark(root.id, "compare");
  }
  t.at("start", root ? "The root waits in the queue" : "An empty tree: nothing to visit");
  let k = 0;
  while (waiting.length) {
    t.count();
    const n = waiting.shift()!;
    q.shift();
    tree.mark(n.id, "done");
    order.put(k, n.val);
    order.clearMarks();
    order.mark(k++, "found");
    const kids = [n.left, n.right].filter((c): c is Node => c !== null);
    for (const c of kids) {
      waiting.push(c);
      q.push(c.val);
      tree.mark(c.id, "compare");
    }
    t.at("visit", kids.length ? `Visit ${n.val}; ${kids.map((c) => c.val).join(" and ")} join the back of the queue` : `Visit ${n.val}: no children to add`);
  }
  order.clearMarks();
  t.at("done", root ? "The queue is empty: every level visited, top to bottom" : "Nothing to visit");
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(order.get(i) as number);
  t.result(out);
}
