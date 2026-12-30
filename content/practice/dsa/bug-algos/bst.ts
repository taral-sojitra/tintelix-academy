import type { Tracer } from "@tintelix/dsa";
import { buildTree } from "../../../dsa/shared/tree";

type In = { tree: (number | null)[]; target: number };

/** BST search with its two turns swapped: smaller goes right and bigger goes left, away from the target. */
export function wrongWay(t: Tracer, { tree: values, target }: In) {
  const { tree, root } = buildTree(t, values);
  t.set("target", target);
  t.at("start", root ? `Find ${target}: smaller left, bigger right` : "An empty tree: nothing to find");
  let n = root;
  while (n) {
    t.count();
    tree.mark(n.id, "active");
    if (target === n.val) {
      tree.mark(n.id, "found");
      t.at("step", `${n.val}: found it`);
      return t.result(true);
    }
    t.at("step", `${n.val} isn't ${target}`);
    const smaller = target < n.val;
    tree.mark(n.id, "bad");
    t.at("bad", `${target} is ${smaller ? "smaller" : "bigger"} than ${n.val}, yet it goes ${smaller ? "right" : "left"}, where everything is ${smaller ? "bigger" : "smaller"} still`);
    tree.mark(n.id, "done");
    n = smaller ? n.right : n.left;
  }
  t.at("none", `The path ran out: it says ${target} isn't in the tree`);
  t.result(false);
}
