import { pyBuild, pyNode, tsBuild, tsNode } from "../shared/tree-listing";

/** A depth-first walk; `at` is where the visit goes among the two recursive calls. */
function depthFirst(name: string, pyName: string, at: 0 | 1 | 2) {
  const tsLines = ["    walk(node.left);", "    walk(node.right);"];
  const pyLines = ["        walk(node.left)", "        walk(node.right)"];
  tsLines.splice(at, 0, "    out.push(node.val); // @visit @changed");
  pyLines.splice(at, 0, "        out.append(node.val)  # @visit @changed");
  return {
    ts: `${tsNode}
export function ${name}(values: (number | null)[]): number[] {
${tsBuild}
  const out: number[] = []; // @start
  function walk(node: TreeNode | null): void { // @enter
    if (!node) return;
${tsLines.join("\n")}
  }
  walk(root);
  return out; // @done
}`,
    py: `${pyNode}
def ${pyName}(values):
${pyBuild}
    out = []  # @start
    def walk(node):  # @enter
        if not node:
            return
${pyLines.join("\n")}
    walk(root)
    return out  # @done`,
  };
}

/** Lesson 12's listings, with site markers (LLD §12). Each builds its tree first, as LeetCode would hand it over. */
export const listings = {
  "by-depth": {
    ts: `${tsNode}
export function levelOrder(values: (number | null)[]): number[] {
${tsBuild}
  const out: number[] = []; // @start
  function collect(node: TreeNode | null, depth: number, want: number): boolean {
    if (!node || depth > want) return false; // @look
    if (depth === want) {
      out.push(node.val);
      return true;
    }
    const left = collect(node.left, depth + 1, want);
    const right = collect(node.right, depth + 1, want);
    return left || right;
  }
  for (let d = 0; collect(root, 0, d); d++); // @pass
  return out; // @done
}`,
    py: `${pyNode}
def level_order(values):
${pyBuild}
    out = []  # @start
    def collect(node, depth, want):
        if not node or depth > want:  # @look
            return False
        if depth == want:
            out.append(node.val)
            return True
        left = collect(node.left, depth + 1, want)
        right = collect(node.right, depth + 1, want)
        return left or right
    d = 0
    while collect(root, 0, d):  # @pass
        d += 1
    return out  # @done`,
  },
  queue: {
    ts: `${tsNode}
export function levelOrder(values: (number | null)[]): number[] {
${tsBuild}
  const out: number[] = []; // @start
  const queue: TreeNode[] = root ? [root] : [];
  while (queue.length) {
    const node = queue.shift()!;
    out.push(node.val); // @visit @changed
    if (node.left) queue.push(node.left);
    if (node.right) queue.push(node.right);
  }
  return out; // @done
}`,
    py: `${pyNode}
def level_order(values):
${pyBuild}
    from collections import deque
    out = []  # @start
    queue = deque([root] if root else [])
    while queue:
        node = queue.popleft()
        out.append(node.val)  # @visit @changed
        if node.left:
            queue.append(node.left)
        if node.right:
            queue.append(node.right)
    return out  # @done`,
  },
  pre: depthFirst("preorder", "preorder", 0),
  post: depthFirst("postorder", "postorder", 2),
  in: depthFirst("inorder", "inorder", 1),
};
