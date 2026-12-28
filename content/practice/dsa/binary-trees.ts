import type { Question } from "@tintelix/schema";

export const binaryTreesQuestions: Question[] = [
  {
    id: "tree-sorted-walk",
    lesson: "dsa-binary-trees",
    step: "in",
    level: 1,
    type: "choice",
    prompt: "Which walk reads a binary search tree's values out in sorted order?",
    options: ["Inorder", "Preorder", "Level order"],
    answer: 0,
    why: "Inorder walks the smaller left subtree, then the node, then the bigger right subtree, so the values come out smallest first.",
  },
  {
    id: "tree-height-walk",
    lesson: "dsa-binary-trees",
    step: "post",
    level: 2,
    type: "choice",
    prompt: "Each node's height is worked out from its children's heights. Which walk order fits?",
    options: ["Postorder: the children, then the node", "Preorder: the node, then its children", "Inorder: left child, node, right child"],
    answer: 0,
    why: "A node can only be finished once its children's answers are back, and postorder visits the node last.",
  },
  {
    id: "tree-deep-chain",
    lesson: "dsa-binary-trees",
    step: "breaks",
    level: 3,
    type: "tradeoff",
    prompt: "A tree that's really a chain of a million nodes, and every node must be visited. How do you walk it?",
    options: [
      { text: "With your own stack, or a queue", why: "No call waits per level, so a million levels can't overflow the call stack." },
      { text: "Plain recursion, as on any tree", why: "One call waits for every level above: a million deep overflows the stack." },
      { text: "A pass from the root for each depth", why: "A million passes, each starting again at the top: about n² looks on a chain." },
    ],
    answer: 0,
  },
];
