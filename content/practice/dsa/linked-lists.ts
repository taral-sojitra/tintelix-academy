import type { Question } from "@tintelix/schema";

export const linkedListsQuestions: Question[] = [
  {
    id: "ll-loop-way",
    lesson: "dsa-linked-lists",
    step: "compare",
    level: 2,
    type: "tradeoff",
    prompt: "You must tell whether a long linked list loops back on itself, storing as little as possible. Which way?",
    options: [
      { text: "Fast and slow pointers", why: "Inside a loop fast gains one node per move, so they meet; nothing is stored, O(1) space." },
      { text: "Remember every node in a set", why: "Also O(n) time, but the set grows as big as the list." },
      { text: "Walk it and give up after a million steps", why: "A long list with no loop can pass a million nodes, so this only guesses." },
    ],
    answer: 0,
  },
  {
    id: "ll-no-binary-search",
    lesson: "dsa-linked-lists",
    step: "breaks",
    level: 2,
    type: "choice",
    prompt: "The values in a linked list are sorted. Why doesn't binary search help?",
    options: ["Reaching the middle node means walking to it", "Binary search needs the values to be numbers", "A linked list can never be sorted"],
    answer: 0,
    why: "There's no nums[i]: reaching node k takes k steps, so each probe costs as much as the walk it was meant to save.",
  },
  {
    id: "ll-reverse-moves",
    lesson: "dsa-linked-lists",
    step: "spot",
    level: 2,
    type: "order",
    prompt: "Reversing a list with prev and curr: put the moves made at each node in order.",
    items: ["Save the node after curr", "Point curr's arrow back at prev", "Move prev on to curr", "Move curr on to the saved node"],
    why: "Save the next node before turning the arrow, or the rest of the list is lost; move prev before curr, or prev loses its place.",
  },
];
