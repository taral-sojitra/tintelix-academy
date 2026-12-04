/** The TreeNode class and the level-order build that each tree listing starts with, as LeetCode hands over root. */
export const tsNode = `class TreeNode {
  constructor(public val: number, public left: TreeNode | null = null, public right: TreeNode | null = null) {}
}
`;
export const pyNode = `class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right
`;
export const tsBuild = `  // LeetCode hands you root; here the tree is built from its level order.
  const nodes = values.map((v) => (v === null ? null : new TreeNode(v)));
  let next = 1;
  for (const node of nodes) {
    if (!node) continue;
    node.left = nodes[next++] ?? null;
    node.right = nodes[next++] ?? null;
  }
  const root = nodes[0] ?? null;
`;
export const pyBuild = `    # LeetCode hands you root; here the tree is built from its level order.
    nodes = [None if v is None else TreeNode(v) for v in values]
    kids = iter(nodes[1:])
    for node in nodes:
        if node:
            node.left = next(kids, None)
            node.right = next(kids, None)
    root = nodes[0] if nodes else None
`;

export const tsOut = `  // LeetCode compares the tree you return; here it's written back out in level order.
  const out: (number | null)[] = [];
  const queue: (TreeNode | null)[] = [root];
  while (queue.length) {
    const node = queue.shift()!;
    out.push(node ? node.val : null);
    if (node) queue.push(node.left, node.right);
  }
  while (out.length && out[out.length - 1] === null) out.pop();
  return out; // @done
`;
export const pyOut = `    # LeetCode compares the tree you return; here it's written back out in level order.
    out = []
    queue = [root]
    while queue:
        node = queue.pop(0)
        out.append(node.val if node else None)
        if node:
            queue += [node.left, node.right]
    while out and out[-1] is None:
        out.pop()
    return out  # @done`;
