/** The Tintelix 50 (HLD, DSA section): the problems in at least three of five lists. Each points to the lesson that stars it, or to a card on the patterns page. */
export const LISTS = ["LeetCode 75", "Top Interview 150", "Hello Interview", "GitHub Top 100", "hynts' Google sheet"] as const;
export type ListName = (typeof LISTS)[number];

export interface FiftyEntry {
  slug: string;
  /** The lists it appears in, in the order above. */
  lists: ListName[];
  /** The lesson whose practice stars it. */
  lesson?: string;
  /** Or a card on /dsa/patterns, for the one problem no lesson teaches. */
  card?: "bits";
}

export const FIFTY: FiftyEntry[] = [
  { slug: "best-time-to-buy-and-sell-stock", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100"], lesson: "arrays-big-o" },
  { slug: "product-of-array-except-self", lists: ["LeetCode 75", "Top Interview 150", "GitHub Top 100", "hynts' Google sheet"], lesson: "arrays-big-o" },
  { slug: "set-matrix-zeroes", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100"], lesson: "arrays-big-o" },
  { slug: "spiral-matrix", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100"], lesson: "arrays-big-o" },
  { slug: "two-sum", lists: ["Top Interview 150", "GitHub Top 100", "hynts' Google sheet"], lesson: "hashing" },
  { slug: "3sum", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100"], lesson: "two-pointers" },
  { slug: "container-with-most-water", lists: ["LeetCode 75", "Top Interview 150", "Hello Interview", "GitHub Top 100", "hynts' Google sheet"], lesson: "two-pointers" },
  { slug: "trapping-rain-water", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100", "hynts' Google sheet"], lesson: "two-pointers" },
  { slug: "longest-substring-without-repeating-characters", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100", "hynts' Google sheet"], lesson: "sliding-window" },
  { slug: "minimum-window-substring", lists: ["Top Interview 150", "GitHub Top 100", "hynts' Google sheet"], lesson: "sliding-window" },
  { slug: "search-in-rotated-sorted-array", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100", "hynts' Google sheet"], lesson: "binary-search" },
  { slug: "combination-sum", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100"], lesson: "backtracking" },
  { slug: "generate-parentheses", lists: ["Top Interview 150", "Hello Interview", "hynts' Google sheet"], lesson: "backtracking" },
  { slug: "word-search", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100"], lesson: "backtracking" },
  { slug: "linked-list-cycle", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100", "hynts' Google sheet"], lesson: "linked-lists" },
  { slug: "remove-nth-node-from-end-of-list", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100"], lesson: "linked-lists" },
  { slug: "reverse-linked-list", lists: ["LeetCode 75", "GitHub Top 100", "hynts' Google sheet"], lesson: "linked-lists" },
  { slug: "decode-string", lists: ["LeetCode 75", "Hello Interview", "hynts' Google sheet"], lesson: "stacks-queues" },
  { slug: "valid-parentheses", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100"], lesson: "stacks-queues" },
  { slug: "binary-tree-level-order-traversal", lists: ["Top Interview 150", "GitHub Top 100", "hynts' Google sheet"], lesson: "binary-trees" },
  { slug: "binary-tree-maximum-path-sum", lists: ["Top Interview 150", "GitHub Top 100", "hynts' Google sheet"], lesson: "binary-trees" },
  { slug: "binary-tree-right-side-view", lists: ["LeetCode 75", "Top Interview 150", "Hello Interview", "GitHub Top 100"], lesson: "binary-trees" },
  { slug: "lowest-common-ancestor-of-a-binary-tree", lists: ["LeetCode 75", "Top Interview 150", "hynts' Google sheet"], lesson: "binary-trees" },
  { slug: "maximum-depth-of-binary-tree", lists: ["LeetCode 75", "Top Interview 150", "Hello Interview", "GitHub Top 100"], lesson: "binary-trees" },
  { slug: "validate-binary-search-tree", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100"], lesson: "binary-search-trees" },
  { slug: "find-median-from-data-stream", lists: ["Top Interview 150", "GitHub Top 100", "hynts' Google sheet"], lesson: "heaps" },
  { slug: "kth-largest-element-in-an-array", lists: ["LeetCode 75", "Top Interview 150", "Hello Interview"], lesson: "heaps" },
  { slug: "merge-k-sorted-lists", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100", "hynts' Google sheet"], lesson: "heaps" },
  { slug: "design-add-and-search-words-data-structure", lists: ["Top Interview 150", "GitHub Top 100", "hynts' Google sheet"], lesson: "tries" },
  { slug: "implement-trie-prefix-tree", lists: ["LeetCode 75", "Top Interview 150", "Hello Interview", "GitHub Top 100", "hynts' Google sheet"], lesson: "tries" },
  { slug: "clone-graph", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100", "hynts' Google sheet"], lesson: "bfs-dfs" },
  { slug: "evaluate-division", lists: ["LeetCode 75", "Top Interview 150", "hynts' Google sheet"], lesson: "bfs-dfs" },
  { slug: "number-of-islands", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100", "hynts' Google sheet"], lesson: "bfs-dfs" },
  { slug: "pacific-atlantic-water-flow", lists: ["Hello Interview", "GitHub Top 100", "hynts' Google sheet"], lesson: "bfs-dfs" },
  { slug: "rotting-oranges", lists: ["LeetCode 75", "Hello Interview", "hynts' Google sheet"], lesson: "bfs-dfs" },
  { slug: "course-schedule", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100", "hynts' Google sheet"], lesson: "topological-sort" },
  { slug: "course-schedule-ii", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100", "hynts' Google sheet"], lesson: "topological-sort" },
  { slug: "coin-change", lists: ["Top Interview 150", "GitHub Top 100", "hynts' Google sheet"], lesson: "dp-1d" },
  { slug: "decode-ways", lists: ["Hello Interview", "GitHub Top 100", "hynts' Google sheet"], lesson: "dp-1d" },
  { slug: "house-robber", lists: ["LeetCode 75", "Top Interview 150", "GitHub Top 100"], lesson: "dp-1d" },
  { slug: "longest-increasing-subsequence", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100", "hynts' Google sheet"], lesson: "dp-1d" },
  { slug: "word-break", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100", "hynts' Google sheet"], lesson: "dp-1d" },
  { slug: "edit-distance", lists: ["LeetCode 75", "Top Interview 150", "hynts' Google sheet"], lesson: "dp-tables" },
  { slug: "maximal-square", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100"], lesson: "dp-tables" },
  { slug: "gas-station", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100"], lesson: "greedy-intervals" },
  { slug: "insert-interval", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100", "hynts' Google sheet"], lesson: "greedy-intervals" },
  { slug: "jump-game", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100"], lesson: "greedy-intervals" },
  { slug: "merge-intervals", lists: ["Top Interview 150", "Hello Interview", "GitHub Top 100", "hynts' Google sheet"], lesson: "greedy-intervals" },
  { slug: "non-overlapping-intervals", lists: ["LeetCode 75", "Hello Interview", "GitHub Top 100"], lesson: "greedy-intervals" },
  { slug: "counting-bits", lists: ["LeetCode 75", "Hello Interview", "GitHub Top 100"], card: "bits" },
];
