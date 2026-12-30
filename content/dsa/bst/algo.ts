import type { Tracer } from "@tintelix/dsa";
import { buildTree, type TreeNodeData as Node } from "../shared/tree";

type In = { tree: (number | null)[]; target: number };
const inorder = (n: Node | null): number[] => (n ? [...inorder(n.left), n.val, ...inorder(n.right)] : []);
const isBst = (root: Node | null) => inorder(root).every((v, i, a) => i === 0 || a[i - 1]! < v);
const shown = (x: number) => (x === -Infinity ? "−∞" : x === Infinity ? "∞" : x);

/** Search the slow way: visit nodes in preorder until the target turns up, ignoring the order of values. */
export function visitAll(t: Tracer, { tree: values, target }: In) {
  const { tree, root } = buildTree(t, values);
  t.set("target", target);
  t.at("start", root ? `Look for ${target} by visiting every node` : "An empty tree: nothing to find");
  const go = (n: Node | null): boolean => {
    if (!n) return false;
    t.count();
    if (n.val === target) {
      tree.mark(n.id, "found");
      t.at("visit", `${n.val}: found it`);
      return true;
    }
    tree.mark(n.id, "dim");
    t.at("visit", `${n.val} isn't ${target}`);
    return go(n.left) || go(n.right);
  };
  const found = go(root);
  if (!found) t.at("none", `${target} isn't in the tree`);
  t.result(found);
}

/** BST search: smaller goes left, bigger goes right, so one path down decides. */
export function bstSearch(t: Tracer, { tree: values, target }: In) {
  const { tree, root } = buildTree(t, values);
  t.set("target", target);
  t.at("start", !root ? "An empty tree: nothing to find" : isBst(root) ? `Find ${target}: smaller left, bigger right` : "This tree breaks the left-smaller, right-bigger rule, so the search can miss");
  let n = root;
  // Each move is told on arrival: a note that named the way before the move would answer the lesson's question.
  let came = "";
  while (n) {
    t.count();
    tree.mark(n.id, "active");
    if (target === n.val) {
      tree.mark(n.id, "found");
      t.at("step", came ? `${came}found it` : `${n.val}: found it`);
      return t.result(true);
    }
    const left = target < n.val;
    t.at("step", `${came}${target} is ${left ? "smaller" : "bigger"} than ${n.val}`);
    tree.mark(n.id, "done");
    const from = n.val;
    n = left ? n.left : n.right;
    came = n ? `${left ? "Left" : "Right"} to ${n.val}: ` : `Nothing to the ${left ? "left" : "right"} of ${from}: `;
  }
  t.at("none", `${came || "The path ran out: "}${target} isn't in the tree`);
  t.result(false);
}

/** BST insert: search for the value; where the search falls off the tree is where it belongs. */
export function bstInsert(t: Tracer, { tree: values, target }: In) {
  const { tree, root } = buildTree(t, values);
  const add = (parent: Node | null, side: "left" | "right" | null) => {
    const id = "new";
    tree.node(id, String(target), parent?.id, side ?? undefined);
    tree.mark(id, "found");
    return { id, val: target, left: null, right: null } as Node;
  };
  t.set("insert", target);
  t.at("start", root ? `Insert ${target}: search for it, and add it where the search falls off` : `An empty tree: ${target} becomes the root`);
  let r = root;
  if (!r) {
    t.count();
    r = add(null, null);
    t.at("attach", `${target} is the root`);
  }
  for (let n: Node = r; n.id !== "new"; ) {
    t.count();
    tree.mark(n.id, "active");
    if (target === n.val) {
      t.at("step", `${target} is already here: nothing to add`);
      break;
    }
    const side = target < n.val ? "left" : "right";
    t.at("step", `${target} is ${side === "left" ? "smaller" : "bigger"} than ${n.val}: go ${side}`);
    tree.mark(n.id, "done");
    const next = n[side];
    if (!next) {
      n[side] = add(n, side);
      t.at("attach", `${n.val} has no ${side} child: ${target} goes there`);
      break;
    }
    n = next;
  }
  // The answer, written out in level order as LeetCode compares it.
  const out: (number | null)[] = [];
  for (const q: (Node | null)[] = [r]; q.length; ) {
    const n = q.shift()!;
    out.push(n ? n.val : null);
    if (n) q.push(n.left, n.right);
  }
  while (out.length && out.at(-1) === null) out.pop();
  t.at("done", "Inserted. Nothing else moved");
  t.result(out);
}

/** Validation the wrong way: check each node only against its own children. */
export function localCheck(t: Tracer, { tree: values }: In) {
  const { tree, root } = buildTree(t, values);
  t.at("start", root ? "Check each node against its two children" : "An empty tree is a valid search tree");
  const go = (n: Node | null): boolean => {
    if (!n) return true;
    t.count();
    const ok = (!n.left || n.left.val < n.val) && (!n.right || n.right.val > n.val);
    tree.mark(n.id, ok ? "done" : "bad");
    t.at("check", ok ? `${n.val}'s children are on the right sides` : `${n.val} has a child on the wrong side`);
    return ok && go(n.left) && go(n.right);
  };
  const ok = go(root);
  t.at("done", ok ? "Every node passed against its children" : "Not a search tree");
  t.result(ok);
}

/** Validation with bounds: pass down the range a node must fit; left lowers the top, right raises the bottom. */
export function boundsCheck(t: Tracer, { tree: values }: In) {
  const { tree, root } = buildTree(t, values);
  t.set("low", "−∞");
  t.set("high", "∞");
  t.at("start", root ? "The root may be anything: the range is −∞ to ∞" : "An empty tree is a valid search tree");
  const go = (n: Node | null, low: number, high: number): boolean => {
    if (!n) return true;
    t.count();
    t.set("low", shown(low));
    t.set("high", shown(high));
    if (n.val <= low || n.val >= high) {
      tree.mark(n.id, "bad");
      t.at("fail", `${n.val} must be between ${shown(low)} and ${shown(high)}, and it isn't`);
      return false;
    }
    tree.mark(n.id, "done");
    t.at("check", `${n.val} fits between ${shown(low)} and ${shown(high)}`);
    return go(n.left, low, n.val) && go(n.right, n.val, high);
  };
  const ok = go(root, -Infinity, Infinity);
  t.at("done", ok ? "Every node fits its range: a binary search tree" : "Not a binary search tree");
  t.result(ok);
}
