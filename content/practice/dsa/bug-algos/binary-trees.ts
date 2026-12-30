import type { Tracer } from "@tintelix/dsa";
import { buildTree, type TreeNodeData } from "../../../dsa/shared/tree";

type In = { tree: (number | null)[] };

/** Level order that takes from the back of the queue: it behaves as a stack, and the levels mix. */
export function takesBack(t: Tracer, { tree: values }: In) {
  const { tree, root, count } = buildTree(t, values);
  const order = t.array("order", Array(count).fill(null));
  // Taken from the back, the queue is a stack, so it is drawn as one.
  const q = t.stack("queue");
  const waiting: TreeNodeData[] = [];
  if (root) {
    waiting.push(root);
    q.push(root.val);
    tree.mark(root.id, "compare");
  }
  t.at("start", root ? "The root waits in the queue" : "An empty tree: nothing to visit");
  let k = 0;
  while (waiting.length) {
    t.count();
    const front = waiting[0]!;
    const n = waiting.pop()!;
    q.pop();
    if (n !== front) {
      tree.mark(n.id, "bad");
      t.at("bad", `Take ${n.val} from the back of the queue: ${front.val}, at the front, has waited longer`);
    }
    tree.mark(n.id, "done");
    order.put(k, n.val);
    order.clearMarks();
    order.mark(k++, "found");
    const kids = [n.left, n.right].filter((c): c is TreeNodeData => c !== null);
    for (const c of kids) {
      waiting.push(c);
      q.push(c.val);
      tree.mark(c.id, "compare");
    }
    t.at("visit", kids.length ? `Visit ${n.val}; ${kids.map((c) => c.val).join(" and ")} join the back of the queue` : `Visit ${n.val}: no children to add`);
  }
  order.clearMarks();
  t.at("done", root ? "The queue is empty, but the levels came out mixed" : "Nothing to visit");
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(order.get(i) as number);
  t.result(out);
}
