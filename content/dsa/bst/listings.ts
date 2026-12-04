import { pyBuild, pyNode, pyOut, tsBuild, tsNode, tsOut } from "../shared/tree-listing";

/** Lesson 13's listings, with site markers (LLD §12). Each builds its tree first, as LeetCode would hand it over. */
export const listings = {
  "visit-all": {
    ts: `${tsNode}
export function contains(values: (number | null)[], target: number): boolean {
${tsBuild}
  function visit(node: TreeNode | null): boolean { // @start
    if (!node) return false;
    if (node.val === target) return true; // @visit
    return visit(node.left) || visit(node.right);
  }
  return visit(root); // @none
}`,
    py: `${pyNode}
def contains(values, target):
${pyBuild}
    def visit(node):  # @start
        if not node:
            return False
        if node.val == target:  # @visit
            return True
        return visit(node.left) or visit(node.right)
    return visit(root)  # @none`,
  },
  local: {
    ts: `${tsNode}
export function isValidBST(values: (number | null)[]): boolean {
${tsBuild}
  function ok(node: TreeNode | null): boolean { // @start
    if (!node) return true;
    if (node.left && node.left.val >= node.val) return false; // @check
    if (node.right && node.right.val <= node.val) return false; // @check
    return ok(node.left) && ok(node.right);
  }
  return ok(root); // @done
}`,
    py: `${pyNode}
def is_valid_bst(values):
${pyBuild}
    def ok(node):  # @start
        if not node:
            return True
        if node.left and node.left.val >= node.val:  # @check
            return False
        if node.right and node.right.val <= node.val:  # @check
            return False
        return ok(node.left) and ok(node.right)
    return ok(root)  # @done`,
  },
  insert: {
    ts: `${tsNode}
export function insertIntoBST(values: (number | null)[], val: number): (number | null)[] {
${tsBuild.replace("const root", "let root")}
  if (!root) root = new TreeNode(val); // @start @attach
  for (let node = root; node.val !== val; ) {
    const side = val < node.val ? "left" : "right"; // @step
    const next = node[side];
    if (!next) {
      node[side] = new TreeNode(val); // @attach @changed
      break;
    }
    node = next;
  }
${tsOut}}`,
    py: `${pyNode}
def insert_into_bst(values, val):
${pyBuild}
    if not root:
        root = TreeNode(val)  # @start @attach
    node = root
    while node.val != val:
        side = "left" if val < node.val else "right"  # @step
        nxt = getattr(node, side)
        if not nxt:
            setattr(node, side, TreeNode(val))  # @attach @changed
            break
        node = nxt
${pyOut}`,
  },
  bounds: {
    ts: `${tsNode}
export function isValidBST(values: (number | null)[]): boolean {
${tsBuild}
  function ok(node: TreeNode | null, low: number, high: number): boolean { // @start
    if (!node) return true;
    if (node.val <= low || node.val >= high) return false; // @fail
    return ok(node.left, low, node.val) && ok(node.right, node.val, high); // @check @changed
  }
  return ok(root, -Infinity, Infinity); // @done
}`,
    py: `${pyNode}
def is_valid_bst(values):
${pyBuild}
    def ok(node, low, high):  # @start
        if not node:
            return True
        if node.val <= low or node.val >= high:  # @fail
            return False
        return ok(node.left, low, node.val) and ok(node.right, node.val, high)  # @check @changed
    return ok(root, float("-inf"), float("inf"))  # @done`,
  },
  search: {
    ts: `${tsNode}
export function searchBST(values: (number | null)[], target: number): boolean {
${tsBuild}
  let node = root; // @start
  while (node) {
    if (target === node.val) return true; // @step
    node = target < node.val ? node.left : node.right; // @changed
  }
  return false; // @none
}`,
    py: `${pyNode}
def search_bst(values, target):
${pyBuild}
    node = root  # @start
    while node:
        if target == node.val:  # @step
            return True
        node = node.left if target < node.val else node.right  # @changed
    return False  # @none`,
  },
};
