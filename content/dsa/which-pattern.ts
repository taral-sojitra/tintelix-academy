/** "Which pattern?" (LLD §12): yes/no questions about a problem's structure, not its keywords. Each answer is another question's id or a lesson step. */
export type Answer = string | { lesson: string; step: string };
export interface PatternQuestion {
  id: string;
  ask: string;
  /** A line under the question, when the question needs an example. */
  hint?: string;
  yes: Answer;
  no: Answer;
}

const spot = (lesson: string) => ({ lesson, step: "spot" });

export const WHICH_PATTERN_START = "graph";

export const WHICH_PATTERN: PatternQuestion[] = [
  { id: "graph", ask: "Can each state be a node and each move an edge?", hint: "Cities and roads, cells and their neighbours, words one letter apart, tasks and \"before\" rules.", yes: "costs", no: "tree" },
  { id: "costs", ask: "Do the moves cost different amounts?", yes: "negative", no: "order" },
  { id: "negative", ask: "Can a move cost less than nothing?", yes: { lesson: "dijkstra", step: "breaks" }, no: spot("dijkstra") },
  { id: "order", ask: "Do the edges say what must come before what?", yes: spot("topological-sort"), no: "arriving" },
  { id: "arriving", ask: "Do edges arrive one at a time, while you keep asking whether two nodes are joined yet?", yes: spot("union-find"), no: spot("bfs-dfs") },
  { id: "tree", ask: "Is it a tree: each item with children, and one root?", yes: "bst", no: "choices" },
  { id: "bst", ask: "Is everything on the left smaller and everything on the right bigger, at every node?", yes: spot("binary-search-trees"), no: spot("binary-trees") },
  { id: "choices", ask: "Is it a best or a count over many choices, where the answer for a part helps build the answer for the whole?", hint: "The most money, the fewest coins, the number of ways.", yes: "two-indices", no: "every" },
  { id: "two-indices", ask: "Does each answer depend on two positions at once: two strings, or a row and a column?", yes: spot("dp-tables"), no: "obvious" },
  { id: "obvious", ask: "Can you show that the obvious choice at each step is never a mistake?", hint: "After sorting, the earliest finish or the furthest reach is usually the candidate.", yes: spot("greedy-intervals"), no: spot("dp-1d") },
  { id: "every", ask: "Do you need every combination, arrangement or path, not just one?", yes: spot("backtracking"), no: "extreme" },
  { id: "extreme", ask: "Do you keep needing the smallest or largest of what's left, or the top k?", yes: spot("heaps"), no: "prefix" },
  { id: "prefix", ask: "Are the items words that you look up by their first letters?", yes: spot("tries"), no: "nesting" },
  { id: "nesting", ask: "Does each item close or settle an earlier one that's still waiting?", hint: "A bracket closing its partner, a warmer day answering colder ones.", yes: spot("stacks-queues"), no: "chain" },
  { id: "chain", ask: "Is it a chain of nodes, each pointing to the next, that you rewire or walk at two speeds?", yes: spot("linked-lists"), no: "ordered" },
  { id: "ordered", ask: "Is there an order you can halve: a sorted array, or answers where \"too small\" turns into \"big enough\"?", yes: spot("binary-search"), no: "run" },
  { id: "run", ask: "Are you after the best unbroken run: a substring or subarray?", yes: spot("sliding-window"), no: "pair" },
  { id: "pair", ask: "Are you looking for two or three items that meet a target together?", yes: "sorted", no: "seen" },
  { id: "sorted", ask: "Is the array sorted, or can you sort it without losing what you need?", yes: spot("two-pointers"), no: spot("hashing") },
  { id: "seen", ask: "Do you need to remember what you've already seen: counts, positions or running sums?", yes: spot("hashing"), no: "smaller" },
  { id: "smaller", ask: "Is the problem made of smaller copies of itself?", yes: spot("recursion"), no: "letters" },
  { id: "letters", ask: "Is it a string whose letters you compare from both ends, or count?", yes: spot("strings"), no: spot("arrays-big-o") },
];
