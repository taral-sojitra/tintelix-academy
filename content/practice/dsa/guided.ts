import type { Question } from "@tintelix/schema";

type Guided = Extract<Question, { type: "guided" }>;
type Parts = Omit<Guided, "id" | "lesson" | "step" | "level" | "type">;

/**
 * Guided solve: one for each pattern lesson, 2 (Arrays and Big O) to 22 (Greedy and intervals), on the lesson's own
 * problem. Seven checkpoints follow lesson 1's six steps: restate, clarify, an edge case, the brute force's time, the
 * pattern, the code's order and a traced test. Written answers are listed first; the card shuffles every option.
 */
const guided = (slug: string, parts: Parts): Guided => ({ id: `guided-${slug}`, lesson: `dsa-${slug}`, step: "practice", level: 3, type: "guided", ...parts });

export const guidedQuestions: Question[] = [
  guided("arrays-big-o", {
    prompt: "Return the sum of every run of k neighbouring numbers, from left to right.",
    run: "pattern",
    leetcode: "product-of-array-except-self",
    restate: {
      options: ["Return the sum of each window of k numbers that sit next to each other, from the left end to the right end.", "Return the biggest sum of k numbers that sit next to each other.", "Return the sum of every choice of k numbers from anywhere in the list."],
      answer: 0,
      why: "Every window, in order, and only numbers that sit next to each other: one sum per window.",
    },
    clarify: {
      options: ["What if k is longer than the list?", "Will the sums be asked for many times over?", "Are the numbers typed in by hand?", "Should the sums be printed?"],
      answer: [0, 1],
      why: "A window longer than the list has no sum at all, and being asked again and again is what makes working out running totals once worth it.",
    },
    edge: { preset: "one", label: "one number, 7, with k 1", wrong: [[], 7], why: "One number and windows of one number: a single window, which sums to 7." },
    brute: { options: ["O(n)", "O(n·k)", "O(n²)", "O(n log n)"], answer: 1, why: "Adding up k numbers afresh for each of about n windows takes n · k additions.", run: "slow" },
    pattern: { misses: ["dsa-two-pointers", "dsa-binary-search", "dsa-hashing"], why: "Running totals: each window's sum is one total minus an earlier one, so every window takes one subtraction." },
    code: { ts: [6, 10], py: [5, 8] },
    test: { label: "2, 5, 1, 3 · k 2", input: { nums: [2, 5, 1, 3], k: 2 }, wrong: [[7, 4], [7, 6]] },
  }),
  guided("strings", {
    prompt: "Say whether the second word is an anagram of the first: the same letters, each as many times, in any order.",
    run: "counts",
    leetcode: "valid-anagram",
    restate: {
      options: ["Say whether the second word uses exactly the letters of the first, each the same number of times.", "Say whether the two words share at least one letter.", "Say whether the second word is the first written backwards."],
      answer: 0,
      why: "An anagram rearranges every letter: the same letters, each as many times, in any order.",
    },
    clarify: {
      options: ["Do repeated letters have to repeat the same number of times?", "Can the words hold characters other than a to z?", "Are the words typed on a phone?", "Should the answer be printed?"],
      answer: [0, 1],
      why: "Counts decide an anagram, so repeats matter; and the alphabet decides whether 26 counts are enough or a map is needed.",
    },
    edge: { preset: "empty", label: "two empty words", wrong: [false], why: "Two empty words use the same letters, none at all, so they count as anagrams." },
    brute: { options: ["O(n)", "O(n log n)", "O(n²)", "O(2ⁿ)"], answer: 2, why: "Finding and crossing out a match in the second word for every letter of the first scans it once per letter: about n² steps." },
    pattern: { misses: ["dsa-sliding-window", "dsa-stacks-queues", "dsa-binary-search"], why: "Same letters, same counts: count each letter of one word, take away the other's, and every count must end at zero." },
    code: { ts: [8, 12], py: [7, 11] },
    test: { label: "stop · pots", input: { s: "stop", t: "pots" }, wrong: [false] },
  }),
  guided("hashing", {
    prompt: "Find the positions of two numbers, in a list in no particular order, that add up to the target, or nothing if no two do.",
    run: "pattern",
    leetcode: "two-sum",
    restate: {
      options: ["Return the positions of two different numbers that add up to the target, or nothing if none do.", "Return the two numbers that add up to the target, biggest first.", "Return how many pairs add up to the target."],
      answer: 0,
      why: "Two positions, at two different places in the list, and one pair is enough.",
    },
    clarify: {
      options: ["Is the list sorted?", "Can one position be used twice?", "Are the numbers all written in decimal?", "Should the positions be printed?"],
      answer: [0, 1],
      why: "A sorted list would let two pointers work with no extra memory, and whether a position can count twice decides what a match is.",
    },
    edge: { preset: "one", label: "one number, 5, target 10", wrong: [[0, 0], -1], why: "One number can't make a pair, since a position can't be used twice: the answer is nothing." },
    brute: { options: ["O(n)", "O(n log n)", "O(n²)", "O(n³)"], answer: 2, why: "Trying every pair checks about n² / 2 pairs.", run: "slow" },
    pattern: { misses: ["dsa-two-pointers", "dsa-binary-search", "dsa-sliding-window"], why: "No order to use, and one pass wanted: remember each number seen in a map, and look up the partner each new one needs." },
    code: { ts: [4, 8], py: [4, 7] },
    test: { label: "4, 7, 1, 9 → 8", input: { nums: [4, 7, 1, 9], target: 8 }, wrong: [[0, 0], [2, 1]] },
  }),
  guided("two-pointers", {
    prompt: "In a sorted list of numbers, find the positions of two numbers that add up to the target, or nothing if no two do.",
    run: "pattern",
    leetcode: "two-sum-ii-input-array-is-sorted",
    restate: {
      options: [
        "Return two different positions whose numbers add up to the target, or nothing if no pair does.",
        "Return the two numbers themselves that add up to the target.",
        "Return every pair of positions whose numbers add up to the target.",
      ],
      answer: 0,
      why: "The answer is two positions, not the numbers at them, and one pair is enough.",
    },
    clarify: {
      options: ["Is the list sorted?", "Can one position be used twice?", "Are the numbers stored as text or as numbers?", "Should the answer be printed or returned?"],
      answer: [0, 1],
      why: "Sorted order is what lets two pointers walk inward, and whether a position can count twice decides when the walk stops.",
    },
    edge: { preset: "empty", label: "an empty list, target 5", wrong: [[0, 0], -1], why: "With no numbers there's no pair, so the answer is nothing, the same as when no two numbers fit." },
    brute: { options: ["O(n)", "O(n log n)", "O(n²)", "O(2ⁿ)"], answer: 2, why: "Trying every pair checks about n² / 2 pairs: fine for ten numbers, slow for a hundred thousand.", run: "slow" },
    pattern: { misses: ["dsa-sliding-window", "dsa-stacks-queues", "dsa-heaps"], why: "Sorted, and looking for a pair: start at both ends, and move the one end that can bring the sum closer." },
    code: { ts: [9, 13], py: [7, 10] },
    test: { label: "1, 3, 5, 6, 7 → 11", input: { nums: [1, 3, 5, 6, 7], target: 11 }, wrong: [[1, 4], [2, 4]] },
  }),
  guided("sliding-window", {
    prompt: "Find the length of the longest stretch of neighbouring letters in which no letter repeats.",
    run: "pattern",
    leetcode: "longest-substring-without-repeating-characters",
    restate: {
      options: ["Return the length of the longest run of neighbouring letters with no letter repeated.", "Return the length of the longest run of one letter repeated.", "Return how many letters appear only once."],
      answer: 0,
      why: "A run of neighbours, with no repeats inside it, and the answer is its length.",
    },
    clarify: {
      options: ["Must the letters sit next to each other?", "Which characters can appear: only a to z, or any?", "Is the text read from a file?", "Should the answer be printed?"],
      answer: [0, 1],
      why: "Neighbours make it a window rather than any choice of letters, and the alphabet decides what the window's set must hold.",
    },
    edge: { preset: "empty", label: "an empty string", wrong: [1, -1], why: "No letters, no stretch: the longest has 0 letters." },
    brute: { options: ["O(n)", "O(n log n)", "O(n²)", "O(n³)"], answer: 2, why: "Starting again from every letter and reading on until a repeat takes up to n steps for each of n starts.", run: "slow" },
    pattern: { misses: ["dsa-two-pointers", "dsa-hashing", "dsa-arrays-big-o"], why: "The best run of neighbours: grow on the right, shrink from the left while a letter repeats, and keep the best length." },
    code: { ts: [6, 10], py: [6, 9] },
    test: { label: "abba", input: { s: "abba", k: 2 }, wrong: [3, 4] },
  }),
  guided("binary-search", {
    prompt: "In a sorted list, find the position of the target, or −1 if it isn't there, without looking at every number.",
    run: "pattern",
    leetcode: "search-insert-position",
    restate: {
      options: ["Return where the target is in the sorted list, or −1 if it isn't there.", "Return the number closest to the target.", "Return where the target would go to keep the list sorted."],
      answer: 0,
      why: "The target's own position if it's there, and −1 if it isn't: no nearest number, no place to insert it.",
    },
    clarify: {
      options: ["Is the list sorted?", "Can the target appear more than once?", "Are the numbers stored on disk?", "Should the answer be printed?"],
      answer: [0, 1],
      why: "Sorted order is what makes halving work, and repeats decide which position counts as the answer.",
    },
    edge: { preset: "empty", label: "an empty list, target 4", wrong: [0, null], why: "Nothing to search: the range is empty from the start, so the answer is −1." },
    brute: { options: ["O(1)", "O(log n)", "O(n)", "O(n log n)"], answer: 2, why: "Checking every number in turn takes up to n looks: fine for a few, slow for ten million.", run: "slow" },
    pattern: { misses: ["dsa-two-pointers", "dsa-sliding-window", "dsa-binary-search-trees"], why: "Sorted: look at the middle and throw away the half that can't hold the target." },
    code: { ts: [9, 13], py: [7, 10] },
    test: { label: "1, 3, 5, 7, 9, 11 → 9", input: { nums: [1, 3, 5, 7, 9, 11], target: 9 }, wrong: [3, -1] },
  }),
  guided("recursion", {
    prompt: "Return the nth Fibonacci number, where the sequence starts 0, 1, 1, 2, 3, remembering each answer so no call is repeated.",
    run: "pattern",
    leetcode: "climbing-stairs",
    restate: {
      options: ["Return the number at position n of 0, 1, 1, 2, 3, 5…, where each is the sum of the two before it.", "Return the sum of the first n numbers of the sequence.", "Return the first n numbers of the sequence."],
      answer: 0,
      why: "One number, the one at position n, counting from 0.",
    },
    clarify: {
      options: ["Does the sequence start at 0 or at 1?", "How big can n get?", "Should the answer be printed?", "Is n typed in by hand?"],
      answer: [0, 1],
      why: "Where it starts shifts every answer by one place, and how big n gets decides whether repeating calls is affordable.",
    },
    edge: { preset: "one", label: "n = 1", wrong: [0, 2], why: "fib(1) is a base case: 1." },
    brute: { options: ["O(n)", "O(n²)", "O(2ⁿ)", "O(log n)"], answer: 2, why: "Straight from the definition, each call makes two more, so the calls roughly double with each step of n.", run: "slow" },
    pattern: { misses: ["dsa-backtracking", "dsa-greedy-intervals", "dsa-sliding-window"], why: "The same smaller answers come back again and again: work each one out once, remember it, and look it up after." },
    // Checking the memo after the base case works as well. An order that checks it too late still returns the right
    // number, only exponentially slower: n = 35 tells it apart within the time limit.
    code: { ts: [3, 7], py: [3, 7], also: { ts: [[0, 2, 1, 3, 4]], py: [[0, 3, 4, 1, 2]] }, cases: [{ n: 35 }] },
    test: { label: "n = 4", input: { n: 4 }, wrong: [2, 5] },
  }),
  guided("backtracking", {
    prompt: "Place n queens on an n × n board so that no two share a row, a column or a diagonal. Return each row's column, trying columns left to right, or nothing if they can't fit.",
    run: "pattern",
    leetcode: "n-queens-ii",
    restate: {
      options: ["Find one way to place n queens so that none attacks another, given as each row's column, or say there is none.", "Count every way to place n queens so that none attacks another.", "Place as many queens as will fit with none attacking another."],
      answer: 0,
      why: "One placement is enough, as a column for each row, and nothing when there's none.",
    },
    clarify: {
      options: ["Is one placement enough, or are all of them wanted?", "If several placements work, which one should come back?", "Is the board drawn on screen?", "Should the queens be numbered?"],
      answer: [0, 1],
      why: "One answer or all of them changes when to stop, and which one, here the first trying columns left to right, makes the answer exact.",
    },
    edge: { preset: "none", label: "n = 3", wrong: [[0, 2, 1], []], why: "Three queens can't fit on a 3 × 3 board: every square of the last row is attacked, so the answer is nothing." },
    brute: { options: ["O(n²)", "O(n!)", "O(nⁿ · n²)", "O(2ⁿ)"], answer: 2, why: "One queen per row gives nⁿ boards, and checking each takes about n² steps.", run: "slow" },
    pattern: { misses: ["dsa-dp-1d", "dsa-greedy-intervals", "dsa-bfs-dfs"], why: "Build the board one choice at a time, and undo a choice as soon as it can't lead anywhere." },
    code: { ts: [8, 11], py: [9, 14] },
    test: { label: "n = 4", input: { nums: [], n: 4 }, wrong: [[0, 2, 1, 3], null] },
  }),
  guided("linked-lists", {
    prompt: "Reverse a linked list in place, and return its values from the new head.",
    run: "reverse",
    leetcode: "reverse-linked-list",
    restate: {
      options: ["Reverse the list so the last node comes first, and return its values from the new head.", "Return the values in sorted order.", "Return the list with its first and last nodes swapped."],
      answer: 0,
      why: "Every arrow turns round, so the last node leads, and the values come back in reverse order.",
    },
    clarify: {
      options: ["Can the list be empty?", "Must it be reversed in place, without new nodes?", "Are the values shown on screen?", "Should the head be printed?"],
      answer: [0, 1],
      why: "An empty list must still work, and in place rules out copying the values into a new list.",
    },
    edge: { preset: "empty", label: "an empty list", wrong: [null, [0]], why: "No nodes: the reverse of an empty list is an empty list." },
    brute: { options: ["O(1)", "O(n)", "O(n log n)", "O(n²)"], answer: 1, why: "Copying the values out and building a new list backwards takes n steps, but n new nodes too: the pattern needs none." },
    pattern: { misses: ["dsa-hashing", "dsa-binary-search", "dsa-sliding-window"], why: "Each node knows only the next one: walk the list once, saving each node's next before turning its arrow round." },
    code: { ts: [13, 16], py: [14, 17] },
    test: { label: "1 → 2 → 3", input: { nums: [1, 2, 3], pos: -1 }, wrong: [[1, 2, 3], [3]] },
  }),
  guided("stacks-queues", {
    prompt: "Say whether every opening bracket in a string of ( ) [ ] { } is closed by the same kind, in the right order.",
    run: "pattern",
    leetcode: "valid-parentheses",
    restate: {
      options: ["Say whether every opening bracket is closed by the same kind, in the right order.", "Say whether there are as many opening brackets as closing ones.", "Say whether the brackets read the same backwards."],
      answer: 0,
      why: "Equal counts aren't enough: each closer must match the kind and close the most recent opener still open.",
    },
    clarify: {
      options: ["Which kinds of bracket can appear?", "Does an empty string count as valid?", "Was the text typed by a person?", "Should the answer be printed?"],
      answer: [0, 1],
      why: "The kinds decide what a match is, and the empty string is the edge case the answer must cover.",
    },
    edge: { preset: "open", label: "((", wrong: [true], why: "Both brackets are still open at the end, so it isn't valid." },
    brute: { options: ["O(n)", "O(n log n)", "O(n²)", "O(2ⁿ)"], answer: 2, why: "Deleting a matched pair and scanning again, until nothing changes, can scan the string about n / 2 times.", run: "slow" },
    pattern: { misses: ["dsa-two-pointers", "dsa-strings", "dsa-recursion"], why: "The newest unfinished bracket must close first: keep the open ones on a stack, and each closer must match the top." },
    code: { ts: [5, 9], py: [5, 10] },
    test: { label: "([]{})", input: { s: "([]{})", temps: [], pings: [] }, wrong: [false] },
  }),
  guided("binary-trees", {
    prompt: "Return a binary tree's values level by level: top to bottom, and left to right within each level.",
    run: "level",
    leetcode: "binary-tree-level-order-traversal",
    restate: {
      options: ["List the values level by level, top to bottom, and left to right within each level.", "List the values from smallest to largest.", "List the values along the leftmost path, top to bottom."],
      answer: 0,
      why: "Every value once, a level at a time, each level left to right.",
    },
    clarify: {
      options: ["Left to right within a level, or right to left?", "Can the tree be empty?", "Are the values all different?", "Should the values be printed?"],
      answer: [0, 1],
      why: "The direction within a level changes the order, and an empty tree must still give an answer.",
    },
    edge: { preset: "empty", label: "an empty tree", wrong: [null, [0]], why: "No nodes, no values: an empty list." },
    brute: { options: ["O(n)", "O(n log n)", "O(n · h)", "O(2ⁿ)"], answer: 2, why: "Walking the tree once for each depth to collect that level costs n steps per level, over h levels.", run: "slow" },
    pattern: { misses: ["dsa-binary-search-trees", "dsa-heaps", "dsa-dp-1d"], why: "Level by level, top to bottom: a queue hands nodes back in the order they were found, so each level comes before the next." },
    code: { ts: [21, 24], py: [23, 27] },
    test: { label: "3, 9, 20, null, null, 15, 7", input: { tree: [3, 9, 20, null, null, 15, 7] }, wrong: [[3, 20, 9, 7, 15], [3, 9, 15, 7, 20]] },
  }),
  guided("binary-search-trees", {
    prompt: "Say whether the target is in a binary search tree, where every value left of a node is smaller and every value right of it is bigger.",
    run: "pattern",
    leetcode: "search-in-a-binary-search-tree",
    restate: {
      options: ["Say whether the target is one of the tree's values.", "Return how deep the target sits in the tree.", "Say whether the tree keeps smaller values on the left."],
      answer: 0,
      why: "A yes or no: is the target there?",
    },
    clarify: {
      options: ["Is every left value smaller, and every right value bigger?", "Can a value appear twice?", "Is the tree drawn on screen?", "Should the answer be printed?"],
      answer: [0, 1],
      why: "The ordering rule is what lets one path decide, and repeats decide which way an equal value would sit.",
    },
    edge: { preset: "empty", label: "an empty tree, target 5", wrong: [true], why: "No nodes, so the target can't be there." },
    brute: { options: ["O(1)", "O(log n)", "O(n)", "O(n log n)"], answer: 2, why: "Visiting every node to look for the target takes n steps, and ignores the order the tree keeps.", run: "slow" },
    pattern: { misses: ["dsa-heaps", "dsa-linked-lists", "dsa-binary-trees"], why: "Smaller on the left, bigger on the right: compare and go one way, so one path down decides." },
    code: { ts: [16, 21], py: [17, 22] },
    test: { label: "8, 3, 10, 1, 6, null, 14 · 6", input: { tree: [8, 3, 10, 1, 6, null, 14], target: 6 }, wrong: [false] },
  }),
  guided("heaps", {
    prompt: "Return the kth largest number in a list, or nothing if there are fewer than k numbers.",
    run: "pattern",
    leetcode: "kth-largest-element-in-an-array",
    restate: {
      options: ["Return the number that would come kth if the list were sorted from biggest to smallest.", "Return the k biggest numbers.", "Return the kth number in the list as given."],
      answer: 0,
      why: "One number: the one in kth place counting down from the biggest, repeats included.",
    },
    clarify: {
      options: ["Do repeated numbers count separately?", "What if there are fewer than k numbers?", "Are the numbers typed in?", "Should the answer be printed?"],
      answer: [0, 1],
      why: "Repeats change which number is kth, and too few numbers needs an answer of its own.",
    },
    edge: { preset: "empty", label: "no numbers, k 1", wrong: [0, -1], why: "With fewer than k numbers there's no kth largest: the answer is nothing." },
    brute: { options: ["O(n)", "O(n log k)", "O(n · k)", "O(2ⁿ)"], answer: 2, why: "Scanning for the biggest number k times, crossing each one off, takes about n steps per pass.", run: "slow" },
    pattern: { misses: ["dsa-binary-search-trees", "dsa-linked-lists", "dsa-binary-search"], why: "Keep only the k biggest so far, with the smallest of them on top, so each new number is compared with one." },
    // Sifting at the start of the next pass only goes wrong when the heap fills on the last number: 5, 4, 3 with k 3.
    code: { ts: [23, 26], py: [20, 23], cases: [{ nums: [5, 4, 3], k: 3 }] },
    // Without the sift up, the top isn't the smallest of the k kept: 5, 4, 3 stays in that order, and 3 comes back.
    test: { label: "5, 4, 3, 10 · k 3", input: { nums: [5, 4, 3, 10], k: 3 }, wrong: [3, 5] },
  }),
  guided("tries", {
    prompt: "Return every word in a list that starts with the letters typed so far, in alphabetical order.",
    run: "pattern",
    leetcode: "search-suggestions-system",
    restate: {
      options: ["Return every word in the list that starts with what was typed, in alphabetical order.", "Return the single word that best matches what was typed.", "Return every word that contains what was typed anywhere in it."],
      answer: 0,
      why: "Every word that begins with the typed letters, sorted: not one best guess, not matches in the middle.",
    },
    clarify: {
      options: ["Does a word that equals the typed letters count?", "In what order should the words come back?", "Are the words typed on a phone?", "Should they be printed?"],
      answer: [0, 1],
      why: "Whether the prefix itself counts as a word changes the answer, and so does the order the words come back in.",
    },
    edge: { preset: "none", label: "car, card, care, cart, cat, dog, dot · cow", wrong: [null, ["car"]], why: "No word starts with cow: the walk falls off the trie, so the answer is an empty list." },
    brute: { options: ["O(p)", "O(n · p)", "O(n²)", "O(2ⁿ)"], answer: 1, why: "Checking the start of each of n words against p typed letters takes about n · p steps.", run: "slow" },
    pattern: { misses: ["dsa-heaps", "dsa-stacks-queues", "dsa-union-find"], why: "Words that share a start share a path: walk down the typed letters once, then collect every word below." },
    // Stepping to the next node before checking it's there works as well.
    code: { ts: [19, 23], py: [16, 19], also: { ts: [[0, 1, 3, 2, 4]], py: [] } },
    test: { label: "tea, ten, to, inn · te", input: { words: ["tea", "ten", "to", "inn"], prefix: "te" }, wrong: [["tea"], ["tea", "ten", "to"]] },
  }),
  guided("bfs-dfs", {
    prompt: "Return the fewest steps from the top-left cell to the bottom-right one, moving up, down, left or right on land, or −1 if there's no way.",
    run: "steps",
    leetcode: "rotting-oranges",
    restate: {
      options: ["Return the fewest moves from the top-left cell to the bottom-right one over land, or −1 if it can't be reached.", "Return how many land cells the grid has.", "Return any path from the top-left cell to the bottom-right one."],
      answer: 0,
      why: "The fewest moves, not any way across, and −1 when there's none.",
    },
    clarify: {
      options: ["Which moves are allowed: four directions, or diagonals too?", "What if the start or the end is water?", "Is the grid shown on screen?", "Should the steps be printed?"],
      answer: [0, 1],
      why: "The moves allowed change every distance, and water at either end means there's no way at all.",
    },
    edge: { preset: "water", label: "000 / 000: all water", wrong: [0, null], why: "The start is water, so there's no way at all: −1." },
    brute: { options: ["O(cells)", "O(cells²)", "O(4^cells)", "O(cells log cells)"], answer: 2, why: "Trying every path from the start and keeping the shortest grows exponentially: each step can branch up to four ways." },
    pattern: { misses: ["dsa-dp-tables", "dsa-backtracking", "dsa-greedy-intervals"], why: "Fewest steps where every step costs the same: spread out from the start one step at a time, so the first time a cell is reached is the shortest way." },
    // Marking a cell and putting it in the queue can go either way round.
    code: { ts: [14, 17], py: [17, 20], also: { ts: [[0, 2, 1, 3]], py: [[0, 1, 3, 2]] } },
    test: { label: "111 / 001 / 111 / 100 / 111", input: { grid: ["111", "001", "111", "100", "111"] }, wrong: [6, -1] },
  }),
];
