import type { DsaLesson, Frame } from "@tintelix/schema";
import { plainTree } from "../shared/tree";

type P = { val: number; left: P | null; right: P | null };
/** Each run's answer worked out on plain objects, so the presets don't trust the traced algorithms. */
function answers(values: (number | null)[], target: number) {
  const search = (n: P | null): boolean => (!n ? false : n.val === target ? true : search(target < n.val ? n.left : n.right));
  const local = (n: P | null): boolean => !n || ((!n.left || n.left.val < n.val) && (!n.right || n.right.val > n.val) && local(n.left) && local(n.right));
  const bounds = (n: P | null, lo: number, hi: number): boolean => !n || (n.val > lo && n.val < hi && bounds(n.left, lo, n.val) && bounds(n.right, n.val, hi));
  let root = plainTree(values) as P | null;
  const fresh = (): P => ({ val: target, left: null, right: null });
  if (!root) root = fresh();
  else
    for (let n = root; n.val !== target; ) {
      const side = target < n.val ? "left" : "right";
      if (!n[side]) {
        n[side] = fresh();
        break;
      }
      n = n[side]!;
    }
  const out: (number | null)[] = [];
  for (const q: (P | null)[] = [root]; q.length; ) {
    const n = q.shift()!;
    out.push(n ? n.val : null);
    if (n) q.push(n.left, n.right);
  }
  while (out.length && out.at(-1) === null) out.pop();
  const original = plainTree(values) as P | null;
  return {
    slow: values.includes(target),
    local: local(original),
    insert: out,
    bounds: bounds(original, -Infinity, Infinity),
    pattern: search(original),
  };
}
const preset = (id: string, label: string, tree: (number | null)[], target: number, edge?: "empty" | "one" | "worst") => ({
  id,
  label,
  input: { tree, target },
  expect: null,
  expectByRun: answers(tree, target),
  ...(edge ? { edge } : {}),
});
type Tree = Extract<Frame["structs"][string], { kind: "tree" }>;
const active = (f: Frame) => (f.structs.tree as Tree).nodes.find((n) => n.mark === "active")?.label;

/** Lesson 13: search and insert follow one path down; validation needs the whole range, not just the parent. */
export const bst: DsaLesson = {
  id: "dsa-binary-search-trees",
  home: "dsa",
  slug: "binary-search-trees",
  topic: "Binary search trees",
  title: "Left is smaller, right is bigger",
  promise: "Search and insert turn left or right; sorted keys build a slow tree.",
  minutes: 12,
  level: 2,
  runs: {
    slow: { algo: "visitAll", label: "Visit every node", listing: "visit-all", time: "O(n)", space: "O(h)" },
    local: { algo: "localCheck", label: "Check children only", listing: "local", time: "O(n)", space: "O(h)", args: ["tree"] },
    insert: { algo: "bstInsert", label: "Insert", listing: "insert", time: "O(h)", space: "O(1)" },
    bounds: { algo: "boundsCheck", label: "Check with a range", listing: "bounds", time: "O(n)", space: "O(h)", args: ["tree"] },
    pattern: { algo: "bstSearch", label: "Search one path", listing: "search", time: "O(h): O(log n) when balanced", space: "O(1)" },
  },
  presets: [
    preset("example", "8, 4, 12, 2, 6, 10, 14 · 5", [8, 4, 12, 2, 6, 10, 14], 5),
    preset("full", "15 nodes · 13", [8, 4, 12, 2, 6, 10, 14, 1, 3, 5, 7, 9, 11, 13, 15], 13),
    preset("trap", "5, 1, 7, null, null, 4, 8 · 4", [5, 1, 7, null, null, 4, 8], 4),
    preset("chain", "1 to 7, inserted in order · 7", [1, null, 2, null, 3, null, 4, null, 5, null, 6, null, 7], 7, "worst"),
    preset("one", "One node · 3", [7], 3, "one"),
    preset("empty", "Empty tree · 5", [], 5, "empty"),
  ],
  input: {
    tree: { kind: "tree", label: "Tree, in level order (null for a gap)", nodes: [0, 15], min: -99, max: 99 },
    target: { kind: "int", label: "Value to find or insert", min: -99, max: 99 },
  },
  counter: "Steps",
  steps: [
    {
      id: "problem",
      part: "problem",
      title: "Smaller left, bigger right",
      short: "The rule",
      text: [
        "In a **binary search tree**, everything in a node's left subtree is smaller than it, and everything in its right subtree is bigger. That holds at every node.",
        "Is 13 in this tree?",
      ],
      run: "pattern",
      preset: "full",
      to: "start",
    },
    {
      id: "visit-all",
      part: "slow",
      title: "Visit every node",
      short: "Visit all",
      text: ["Any walk from lesson 12 will find it: here 13 turns up after {slowSteps} visits. But that ignores the rule, and the rule is the whole point of the tree."],
      run: "slow",
      preset: "full",
    },
    {
      id: "search",
      part: "pattern",
      title: "One path down",
      short: "Search",
      text: [
        "Compare with the node. Smaller? It can only be on the left. Bigger? Only on the right. Each comparison rules out a whole subtree.",
        "13 is found in {patternSteps} steps: the height of the tree, not its size.",
      ],
      run: "pattern",
      preset: "full",
      predict: {
        at: { site: "step", nth: 1 },
        ask: "13 is bigger than 8. Where can it be?",
        options: ["Only in 8's right subtree", "Anywhere below 8", "Only in 8's left subtree"],
        answer: 0,
        check: (f) => (active(f) === "12" ? 0 : active(f) === "4" ? 2 : 1),
      },
    },
    {
      id: "compare",
      part: "pattern",
      title: "Height, not size",
      short: "Compare",
      text: ["15 nodes: visiting takes {slowSteps}, one path {patternSteps}. A balanced tree of a million values is only about 20 levels deep."],
      run: "pattern",
      preset: "full",
      compare: ["slow", "pattern"],
    },
    {
      id: "insert",
      part: "pattern",
      title: "Insert where the search falls off",
      short: "Insert",
      text: [
        "To insert 5, search for it: 8, then 4, then 6. 6 has no left child, and that's exactly where 5 belongs.",
        "That's {insertSteps} steps, and nothing else in the tree moves. Read the tree in order (lesson 12's inorder) and the values still come out sorted.",
      ],
      run: "insert",
      preset: "example",
    },
    {
      id: "local",
      part: "slow",
      title: "Is it really a search tree?",
      short: "Check children",
      text: [
        "The quick check compares each node with its two children: here every node passes, {localSteps} checks.",
        "But 4 sits in 5's right subtree, where everything must be bigger than 5. Checking only neighbours misses it.",
      ],
      run: "local",
      preset: "trap",
    },
    {
      id: "bounds",
      part: "pattern",
      title: "Pass the range down",
      short: "Range check",
      text: [
        "Give each node the range it must fit. The root may be anything. Going left, the node's value becomes the new top; going right, it becomes the new bottom.",
        "Watch the range shrink as the walk goes down, and see which node falls outside it.",
      ],
      run: "bounds",
      preset: "trap",
      predict: {
        at: { site: "check", nth: 3 },
        ask: "7 fits. Next comes 4, on 7's left. What range must 4 fit?",
        options: ["Between 5 and 7", "Anything below 7", "Anything below 8"],
        answer: 0,
        check: (f) => (f.vars.low === 5 && f.vars.high === 7 ? 0 : f.vars.high === 7 ? 1 : 2),
      },
    },
    {
      id: "breaks",
      part: "breaks",
      title: "When the tree leans",
      short: "Breaks",
      text: [
        "Insert 1, 2, 3 and on, in order, and each lands to the right of the last: a chain. Finding 7 takes {patternSteps} steps, no better than a list.",
        "Balanced trees (AVL, red-black) rotate as they insert to stay about log n tall. Most languages' sorted maps are built on them.",
      ],
      run: "pattern",
      preset: "chain",
    },
    {
      id: "spot",
      part: "spot",
      title: "When to reach for a search tree",
      short: "Spot it",
      text: ["Reach for a binary search tree when sorted data keeps changing: insert, delete and find, all while staying in order. The card sums it up."],
      run: "pattern",
      preset: "full",
      from: "end",
    },
    {
      id: "practice",
      part: "practice",
      title: "Your turn",
      short: "Practice",
      text: [
        "Search in a Binary Search Tree is this lesson's one path down. Validate Binary Search Tree is the range check. Kth Smallest Element counts through an inorder walk. Delete Node in a BST searches first, then mends the gap.",
      ],
      run: "bounds",
      preset: "trap",
      from: "end",
    },
    {
      id: "recap",
      part: "recap",
      title: "What to remember",
      short: "Recap",
      text: ["Smaller left, bigger right, at every node. Search and insert follow one path down: O(h), about log n when the tree is balanced. Inorder reads the values sorted. To validate, pass each node the whole range it must fit, not just its parent."],
      run: "insert",
      preset: "example",
      from: "end",
    },
  ],
  card: {
    signal: "Sorted data that keeps changing, or any question about a binary search tree",
    reachFor: "A binary search tree: smaller goes left, bigger goes right, so one path down finds any value",
    askYourself: "Is every value in the left subtree smaller, not just the left child?",
    whyItWorks: "Each comparison rules out a whole subtree, so a balanced tree is searched in about log n steps",
    trap: "Check each node against the whole range from above, not just its parent; sorted inserts make a chain",
  },
  practice: [
    { slug: "search-in-a-binary-search-tree", core: false },
    { slug: "validate-binary-search-tree", core: true },
    { slug: "kth-smallest-element-in-a-bst", core: false },
    { slug: "delete-node-in-a-bst", core: false },
    { slug: "minimum-absolute-difference-in-bst", core: false },
  ],
  ask: ["Can values repeat? If so, which side do equal values go?", "Is the tree balanced?", "Can I change the tree, or must it stay as it is?"],
  buildsOn: ["dsa-binary-trees", "dsa-binary-search"],
  questions: [],
  cheatsheet: [
    { heading: "The rule", text: ["Everything in a node's left subtree is smaller; everything in its right subtree is bigger. Inorder reads the values sorted."] },
    { heading: "Search and insert", text: ["Compare and go left or right until you find it, or fall off: that gap is where an insert goes. O(h) time: log n balanced, n for a chain."] },
    { heading: "Validate", text: ["Pass a range down: left children get (low, node), right children get (node, high). Or check that inorder is strictly increasing."] },
  ],
};
