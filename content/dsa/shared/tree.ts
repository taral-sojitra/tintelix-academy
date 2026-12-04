import type { Tracer, TTree } from "@tintelix/dsa";

export type TreeNodeData = { id: string; val: number; left: TreeNodeData | null; right: TreeNodeData | null };

/** Builds a traced tree from LeetCode's level order: each node that isn't null takes the next two values as its children. */
export function buildTree(t: Tracer, values: (number | null)[], id = "tree"): { tree: TTree; root: TreeNodeData | null; count: number } {
  const tree = t.tree(id);
  const nodes = values.map((v, i): TreeNodeData | null => (v === null ? null : { id: `t${i}`, val: v, left: null, right: null }));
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

/** The same tree as plain objects, for working out expected answers without the tracer. */
export function plainTree(values: (number | null)[]) {
  type P = { val: number; left: P | null; right: P | null };
  const nodes = values.map((v): P | null => (v === null ? null : { val: v, left: null, right: null }));
  let next = 1;
  for (const n of nodes) {
    if (!n) continue;
    n.left = nodes[next++] ?? null;
    n.right = nodes[next++] ?? null;
  }
  return nodes[0] ?? null;
}
