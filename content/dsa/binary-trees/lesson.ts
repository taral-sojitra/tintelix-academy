import type { DsaLesson, Frame } from "@tintelix/schema";

type N = { val: number; left: N | null; right: N | null };
/** Each run's answer worked out with plain recursion and a plain queue, so the presets don't trust the traced algorithms. */
function answers(values: (number | null)[]) {
  const nodes = values.map((v) => (v === null ? null : ({ val: v, left: null, right: null } as N)));
  let next = 1;
  for (const n of nodes) {
    if (!n) continue;
    n.left = nodes[next++] ?? null;
    n.right = nodes[next++] ?? null;
  }
  const root = nodes[0] ?? null;
  const dfs = (n: N | null, at: 0 | 1 | 2): number[] => {
    if (!n) return [];
    const parts = [dfs(n.left, at), dfs(n.right, at)];
    parts.splice(at, 0, [n.val]);
    return parts.flat();
  };
  const level: number[] = [];
  for (const q = root ? [root] : []; q.length; ) {
    const n = q.shift()!;
    level.push(n.val);
    if (n.left) q.push(n.left);
    if (n.right) q.push(n.right);
  }
  return { slow: level, level, pre: dfs(root, 0), post: dfs(root, 2), in: dfs(root, 1) };
}
const preset = (id: string, label: string, tree: (number | null)[], edge?: "empty" | "one" | "worst") => ({ id, label, input: { tree }, expect: null, expectByRun: answers(tree), ...(edge ? { edge } : {}) });
type Tree = Extract<Frame["structs"][string], { kind: "tree" }>;
const active = (f: Frame) => (f.structs.tree as Tree).nodes.find((n) => n.mark === "active")?.label;
const visited = (f: Frame, i: number) => {
  const o = f.structs.order as Extract<Frame["structs"][string], { kind: "array" }>;
  return o.values[i];
};

/** Lesson 12: four walks light up one tree, and when to use each. */
export const binaryTrees: DsaLesson = {
  id: "dsa-binary-trees",
  home: "dsa",
  slug: "binary-trees",
  topic: "Binary trees",
  title: "Four ways to walk a tree",
  promise: "Four traversal orders light up one tree, and when to use each.",
  minutes: 12,
  level: 2,
  runs: {
    slow: { algo: "byDepth", label: "A pass per depth", listing: "by-depth", time: "O(n · h)", space: "O(h)" },
    level: { algo: "levelOrder", label: "Level order", listing: "queue", time: "O(n)", space: "O(width)" },
    pre: { algo: "preorder", label: "Preorder", listing: "pre", time: "O(n)", space: "O(h)" },
    post: { algo: "postorder", label: "Postorder", listing: "post", time: "O(n)", space: "O(h)" },
    in: { algo: "inorder", label: "Inorder", listing: "in", time: "O(n)", space: "O(h)" },
  },
  presets: [
    preset("example", "4, 2, 6, 1, 3, 5, 7", [4, 2, 6, 1, 3, 5, 7]),
    preset("gaps", "1, 2, 3, null, 4, null, 5", [1, 2, 3, null, 4, null, 5]),
    preset("chain", "A chain of 6", [1, null, 2, null, 3, null, 4, null, 5, null, 6], "worst"),
    preset("full", "15 nodes", [8, 4, 12, 2, 6, 10, 14, 1, 3, 5, 7, 9, 11, 13, 15]),
    preset("one", "One node", [7], "one"),
    preset("empty", "Empty tree", [], "empty"),
  ],
  input: { tree: { kind: "tree", label: "Tree, in level order (null for a gap)", nodes: [0, 15], min: -99, max: 99 } },
  counter: "Visits",
  steps: [
    {
      id: "problem",
      part: "problem",
      title: "Visit every node once",
      short: "The tree",
      text: [
        "In a **binary tree** each node has at most two children, left and right; the node at the top is the **root**.",
        "To visit every node exactly once you have to pick an order. There are four standard ones, and each suits different jobs.",
      ],
      run: "in",
      preset: "example",
      to: "start",
    },
    {
      id: "pre",
      part: "pattern",
      title: "Preorder: the node first",
      short: "Preorder",
      text: [
        "Visit the node, then walk its whole left subtree, then its right.",
        "Every parent comes before its children, so preorder is how you copy a tree or write it out.",
      ],
      run: "pre",
      preset: "example",
      predict: {
        at: { site: "visit", nth: 2 },
        ask: "4 and 2 are visited. Which node is reached next?",
        options: ["1, the left child of 2", "6, the right child of 4", "3, the right child of 2"],
        answer: 0,
        check: (f) => (active(f) === "1" ? 0 : active(f) === "6" ? 1 : 2),
      },
    },
    {
      id: "in",
      part: "pattern",
      title: "Inorder: the node in the middle",
      short: "Inorder",
      text: [
        "Walk the left subtree, visit the node, then walk the right. On this tree that's 1 to 7, in order.",
        "That's no accident: every node here has smaller values on its left and bigger on its right. That's a binary search tree, the next lesson.",
      ],
      run: "in",
      preset: "example",
    },
    {
      id: "post",
      part: "pattern",
      title: "Postorder: the node last",
      short: "Postorder",
      text: [
        "Walk both subtrees, then visit the node. A node is finished only after its children are.",
        "That's the order for anything a node works out from its children: sizes, heights, sums, or deleting the tree.",
      ],
      run: "post",
      preset: "example",
    },
    {
      id: "by-depth",
      part: "slow",
      title: "Level by level, a pass at a time",
      short: "Pass per depth",
      text: [
        "Now visit the tree level by level: 4, then 2 and 6, then the bottom row. One way is to walk from the root once for each depth, collecting that depth's nodes.",
        "That's {slowSteps} looks for 7 nodes, because every pass starts again at the top.",
      ],
      run: "slow",
      preset: "example",
    },
    {
      id: "level",
      part: "pattern",
      title: "A queue does it in one walk",
      short: "Level order",
      text: [
        "Put the root in a **queue**. Then repeat: take the front node, visit it, and put its children at the back. A level is finished before the next one starts.",
        "That's {levelSteps} visits, each node once: O(n).",
      ],
      run: "level",
      preset: "example",
      predict: {
        at: { site: "visit", nth: 1 },
        ask: "4 is visited, and 2 and 6 join the queue. Which node is visited next?",
        options: ["2, at the front", "6, the last to join", "1, the leftmost node"],
        answer: 0,
        check: (f) => (visited(f, 1) === 2 ? 0 : visited(f, 1) === 6 ? 1 : 2),
      },
    },
    {
      id: "compare",
      part: "pattern",
      title: "Starting over costs",
      short: "Compare",
      text: ["A tree that's really a chain of 6: a pass per depth takes {slowSteps} looks, the queue {levelSteps} visits."],
      run: "level",
      preset: "chain",
      compare: ["slow", "level"],
    },
    {
      id: "breaks",
      part: "breaks",
      title: "Deep trees and the call stack",
      short: "Breaks",
      text: [
        "A depth-first walk keeps one call waiting for every level above the node it's on. On this chain that's 6 calls deep, and on a chain of a million nodes it overflows the stack.",
        "For very deep trees, walk with your own stack, or use the queue.",
      ],
      run: "pre",
      preset: "chain",
    },
    {
      id: "spot",
      part: "spot",
      title: "Which walk to reach for",
      short: "Spot it",
      text: ["Preorder to copy, inorder for sorted values, postorder for answers built from children, level order for levels and nearest first. The card sums it up."],
      run: "in",
      preset: "example",
      from: "end",
    },
    {
      id: "practice",
      part: "practice",
      title: "Your turn",
      short: "Practice",
      text: [
        "Maximum Depth of Binary Tree is postorder: a node's depth comes from its children's. Level Order Traversal and Right Side View use the queue, one level at a time. Lowest Common Ancestor asks each subtree whether it holds p or q. Binary Tree Maximum Path Sum is postorder too: each node returns its best path down and checks the path that bends through it.",
      ],
      run: "level",
      preset: "example",
      from: "end",
    },
    {
      id: "recap",
      part: "recap",
      title: "What to remember",
      short: "Recap",
      text: ["Depth first walks go down before across: preorder visits the node first, inorder in the middle, postorder last. Level order goes across before down, with a queue. All four visit each node once: O(n)."],
      run: "in",
      preset: "full",
      from: "end",
    },
  ],
  card: {
    signal: "A tree where every node must be visited: copy it, sum it, measure it, or read it level by level",
    reachFor: "Depth first (pre, in, post order) with recursion, or breadth first (level order) with a queue",
    askYourself: "Does a node need its children's answers first, its parent's, or a whole level at once?",
    whyItWorks: "Each node is visited once; the call stack or the queue remembers what's still to visit",
    trap: "Check for a missing child before going down; a very deep tree can overflow the recursion",
  },
  practice: [
    { slug: "maximum-depth-of-binary-tree", core: true },
    { slug: "binary-tree-level-order-traversal", core: true },
    { slug: "binary-tree-right-side-view", core: true },
    { slug: "lowest-common-ancestor-of-a-binary-tree", core: true },
    { slug: "binary-tree-maximum-path-sum", core: true },
  ],
  ask: ["Can the tree be empty?", "Do you need the nodes in a particular order?", "How deep can the tree get?"],
  buildsOn: ["dsa-recursion", "dsa-stacks-queues"],
  questions: [],
  cheatsheet: [
    { heading: "Depth first", text: ["Pre: node, left, right. In: left, node, right. Post: left, right, node. Recursion: O(n) time, O(h) stack, where h is the height."] },
    { heading: "Breadth first", text: ["Queue the root. While the queue isn't empty: take the front, visit it, queue its children. O(n) time, O(width) space."] },
    { heading: "Which order", text: ["Copy or write out a tree: pre. Sorted values from a search tree: in. Heights, sizes, deleting: post. Levels, or nearest first: level order."] },
  ],
};
