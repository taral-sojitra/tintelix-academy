import type { Algo } from "@tintelix/dsa";
import type { Question } from "@tintelix/schema";
import * as arrays from "./bug-algos/arrays-big-o";
import * as backtracking from "./bug-algos/backtracking";
import * as bfsDfs from "./bug-algos/bfs-dfs";
import * as binarySearch from "./bug-algos/binary-search";
import * as binaryTrees from "./bug-algos/binary-trees";
import * as bst from "./bug-algos/bst";
import * as dijkstra from "./bug-algos/dijkstra";
import * as dp1d from "./bug-algos/dp-1d";
import * as dpTables from "./bug-algos/dp-tables";
import * as greedy from "./bug-algos/greedy-intervals";
import * as hashing from "./bug-algos/hashing";
import * as heaps from "./bug-algos/heaps";
import * as linkedLists from "./bug-algos/linked-lists";
import * as recursion from "./bug-algos/recursion";
import * as slidingWindow from "./bug-algos/sliding-window";
import * as stacksQueues from "./bug-algos/stacks-queues";
import * as strings from "./bug-algos/strings";
import * as topologicalSort from "./bug-algos/topological-sort";
import * as tries from "./bug-algos/tries";
import * as unionFind from "./bug-algos/union-find";
import * as twoPointers from "./bug-algos/two-pointers";

type Bug = Extract<Question, { type: "bug" }>;
type Change = Bug["change"];
type FailsOn = { preset: string } | { input: { label: string; value: Record<string, unknown> } };

/**
 * Find the bug: one bug for each pattern lesson, 2 (Arrays and Big O) to 22 (Greedy and intervals). Each is the code a
 * step of the lesson shows, with one line changed in each language. A card shows the changed code, what it should do and
 * one input with its right answer; the learner taps the wrong line, then watches the buggy run go wrong.
 */
const bug = (slug: string, step: string, run: string, failsOn: FailsOn, prompt: string, change: Change, why: string): Bug => ({
  id: `bug-${slug}`,
  lesson: `dsa-${slug}`,
  step,
  level: 2,
  type: "bug",
  prompt,
  run,
  ...failsOn,
  change,
  why,
});

export const bugQuestions: Question[] = [
  bug(
    "arrays-big-o",
    "prefix",
    "pattern",
    { preset: "example" },
    "Return the sum of every run of k neighbouring numbers, from left to right, using prefix sums.",
    { ts: ["for (let i = 0; i + k <= nums.length; i++) {", "for (let i = 0; i + k < nums.length; i++) { // @bad"], py: ["for i in range(len(nums) - k + 1):", "for i in range(len(nums) - k):  # @bad"] },
    "The last window starts at n − k, and it ends exactly at the last number, so its start must be allowed: the loop needs i + k to reach n, not stop just below it. One window short is the classic off-by-one.",
  ),
  bug(
    "strings",
    "counts",
    "counts",
    { preset: "listen" },
    "Say whether the second word uses exactly the same letters as the first, each as many times.",
    { ts: ["counts.set(ch, (counts.get(ch) ?? 0) - 1); // @uncount", "counts.set(ch, (counts.get(ch) ?? 0) + 1); // @bad"], py: ["counts[ch] = counts.get(ch, 0) - 1  # @uncount", "counts[ch] = counts.get(ch, 0) + 1  # @bad"] },
    "The second loop must take each letter of the second word away, so matching letters cancel back to 0. Adding them again doubles every count, and no count can end at 0.",
  ),
  bug(
    "hashing",
    "one-pass",
    "pattern",
    { preset: "example" },
    "Find the positions of two numbers that add up to the target in one pass, or nothing if no two do.",
    { ts: ["seen.set(nums[i], i); // @store", "seen.set(need, i); // @bad"], py: ["seen[x] = i  # @store", "seen[need] = i  # @bad"] },
    "The map must hold the numbers already seen, so a later number can find the partner it needs. Storing each number's need instead means the lookup searches earlier needs, not earlier numbers, so a partner is never found.",
  ),
  bug(
    "two-pointers",
    "inward",
    "pattern",
    { input: { label: "1, 3, 4, 6 → 8", value: { nums: [1, 3, 4, 6], target: 8 } } },
    "Find two numbers at different positions in a sorted list that add up to the target, and return their positions, or nothing if no two do.",
    { ts: ["while (lo < hi) {", "while (lo <= hi) { // @bad"], py: ["while lo < hi:", "while lo <= hi:  # @bad"] },
    "With lo <= hi the loop runs once more when lo meets hi, so a number is added to itself: 4 + 4 makes 8 from one 4. The loop must stop when the pointers meet.",
  ),
  bug(
    "sliding-window",
    "grow-shrink",
    "pattern",
    { input: { label: "abba", value: { s: "abba", k: 2 } } },
    "Find the length of the longest stretch of neighbouring letters in which no letter repeats.",
    { ts: ["while (inWindow.has(s[right])) { // @changed", "if (inWindow.has(s[right])) { // @bad"], py: ["while s[right] in in_window:  # @changed", "if s[right] in in_window:  # @bad"] },
    "Dropping one letter from the left doesn't always remove the repeat: the copy can sit further in. The window must keep shrinking while the new letter is still inside, which takes a loop, not a single check.",
  ),
  bug(
    "binary-search",
    "halve",
    "pattern",
    { input: { label: "2, 5, 8, 12, 16, 23, 38, 56, 72, 91 → 23", value: { nums: [2, 5, 8, 12, 16, 23, 38, 56, 72, 91], target: 23 } } },
    "Find the position of the target in a sorted list, or −1 if it isn't there, by halving the range.",
    { ts: ["lo = mid + 1; // @lo", "lo = mid; // @bad"], py: ["lo = mid + 1  # @lo", "lo = mid  # @bad"] },
    "The middle was just checked and is too small, so the range must move past it. Moving lo onto the middle instead means that once lo and mid are the same cell, nothing changes, and the loop runs forever.",
  ),
  bug(
    "recursion",
    "memo",
    "pattern",
    { preset: "example" },
    "Return the nth Fibonacci number, where the sequence starts 0, 1, 1, 2, 3, remembering each answer so no call is repeated.",
    { ts: ["if (k <= 1) return k; // @base", "if (k <= 1) return 1; // @base @bad"], py: ["return k  # @base", "return 1  # @base @bad"] },
    "The base cases are fib(0) = 0 and fib(1) = 1, so returning k gives both. Returning 1 makes fib(0) wrong, and every answer built on it comes out one step too big.",
  ),
  bug(
    "backtracking",
    "backtrack",
    "pattern",
    { input: { label: "n = 4", value: { nums: [1, 2, 3], n: 4 } } },
    "Place n queens on an n × n board so that no two share a row, a column or a diagonal; return each row's column, or nothing if they can't fit.",
    { ts: ["cols.every((qc, qr) => qc !== c && Math.abs(qc - c) !== r - qr);", "cols.every((qc, qr) => qc !== c && qc - c !== r - qr); // @bad"], py: ["return all(qc != c and abs(qc - c) != r - qr for qr, qc in enumerate(cols))", "return all(qc != c and qc - c != r - qr for qr, qc in enumerate(cols))  # @bad"] },
    "Two queens share a diagonal when their column gap equals their row gap, whichever way the gap goes. Without the absolute value, the check only catches an earlier queen up and to the right, so queens on the other diagonal get placed.",
  ),
  bug(
    "linked-lists",
    "reverse",
    "reverse",
    { input: { label: "1 → 2 → 3 → 4 → 5", value: { nums: [1, 2, 3, 4, 5], pos: -1 } } },
    "Reverse a linked list in place by flipping each arrow, and return its numbers from the new head.",
    { ts: ["curr = next; // @step", "curr = curr.next; // @bad"], py: ["curr = nxt  # @step", "curr = curr.next  # @bad"] },
    "By the time curr steps on, its arrow already points back at prev, so curr.next leads backwards. That's why the next node is saved before the flip: curr must step to the saved node.",
  ),
  bug(
    "stacks-queues",
    "stack",
    "pattern",
    { input: { label: "((", value: { s: "((", temps: [55, 50, 45], pings: [10, 20] } } },
    "Say whether every opening bracket is closed by the right kind, in the right order.",
    { ts: ["return stack.length === 0; // @done", "return true; // @bad"], py: ["return not stack  # @done", "return True  # @bad"] },
    "Reaching the end without a mismatch isn't enough: an opening bracket still on the stack was never closed. The answer is yes only when the stack ends empty.",
  ),
  bug(
    "binary-trees",
    "level",
    "level",
    { preset: "example" },
    "Return the tree's values level by level, top to bottom and left to right within each level.",
    { ts: ["const node = queue.shift()!;", "const node = queue.pop()!; // @bad"], py: ["node = queue.popleft()", "node = queue.pop()  # @bad"] },
    "Level order needs first in, first out: a node waiting since the level above must be visited before its children. Taking from the back makes the queue a stack, and the walk dives down one side instead.",
  ),
  bug(
    "binary-search-trees",
    "search",
    "pattern",
    { input: { label: "8, 4, 12, 2, 6, 10, 14, 1, 3, 5, 7, 9, 11, 13, 15 · 13", value: { tree: [8, 4, 12, 2, 6, 10, 14, 1, 3, 5, 7, 9, 11, 13, 15], target: 13 } } },
    "Say whether the target is in a binary search tree, where every value on a node's left is smaller and every value on its right is bigger.",
    { ts: ["node = target < node.val ? node.left : node.right; // @changed", "node = target < node.val ? node.right : node.left; // @bad"], py: ["node = node.left if target < node.val else node.right  # @changed", "node = node.right if target < node.val else node.left  # @bad"] },
    "A smaller target can only be on the left, where the smaller values are. With the two turns swapped, every step heads away from the target, and the walk ends at a leaf without finding a value that's there.",
  ),
  bug(
    "heaps",
    "top-k",
    "pattern",
    { preset: "example" },
    "Return the kth largest number, keeping the k biggest numbers seen so far in a heap with the smallest of them on top.",
    { ts: ["} else if (x <= heap[0]) {", "} else if (x >= heap[0]) { // @bad"], py: ["elif x <= heap[0]:", "elif x >= heap[0]:  # @bad"] },
    "The top is the smallest of the k biggest, so a number no bigger than it can't join them and is skipped. Turned round, the test throws away the big numbers and lets the small ones in.",
  ),
  bug(
    "tries",
    "walk",
    "pattern",
    { input: { label: "car, card, care, cart, cat, dog, dot · car", value: { words: ["car", "card", "care", "cart", "cat", "dog", "dot"], prefix: "car" } } },
    "Return every word in the list that starts with the prefix, in alphabetical order, using a trie.",
    { ts: ["if (n.end) out.push(word); // @collect", "if (!n.children.size) out.push(word); // @collect @bad"], py: ["if n.end:", "if not n.children:  # @bad"] },
    "A word can end partway down a branch: car ends at r, and card and care carry on below it. That's why each node has an end flag. Counting only nodes with nothing below them loses every word that starts a longer one.",
  ),
  bug(
    "bfs-dfs",
    "steps",
    "steps",
    { input: { label: "11000 / 11000 / 00100 / 00011", value: { grid: ["11000", "11000", "00100", "00011"] } } },
    "Return the fewest steps from the top-left cell to the bottom-right one, moving up, down, left or right on land, or −1 if there's no way.",
    { ts: ['if (grid[ny]?.[nx] === "1" && dist[ny][nx] < 0) {', 'if (grid[ny]?.[nx] === "1") { // @bad'], py: ["if land(ny, nx) and dist[ny][nx] < 0:", "if land(ny, nx):  # @bad"] },
    "Without the check, a cell already reached is claimed again from each of its neighbours, with a bigger count, and goes back in the queue. When the bottom-right can't be reached, the island's cells keep sending each other back into the queue, so it never empties.",
  ),
  bug(
    "topological-sort",
    "kahn",
    "pattern",
    { input: { label: "0 → 1 → 2 → 3 → 1", value: { courses: { nodes: 4, edges: [[0, 1], [1, 2], [2, 3], [3, 1]] } } } },
    "Return an order to take the courses so each comes after its prerequisites, or an empty list if no order exists.",
    { ts: ["return order.length === n ? order : []; // @done @cycle", "return order; // @done @cycle @bad"], py: ["return order if len(order) == n else []  # @done @cycle", "return order  # @done @cycle @bad"] },
    "Courses in a cycle never reach zero prerequisites, so they never join the queue. When the queue empties early, the order is missing courses, and the only honest answer is that no order exists: that's what the length check catches.",
  ),
  bug(
    "dijkstra",
    "dijkstra",
    "pattern",
    { input: { label: "0→1 takes 4, 0→2 takes 3, 2→1 takes 2", value: { roads: { nodes: 3, edges: [[0, 1, 4], [0, 2, 3], [2, 1, 2]] } } } },
    "Return the quickest time from place 0 to every place along one-way roads, or −1 where a place can't be reached.",
    { ts: ["if (!settled[q] && d + w < best[q]) { // @keep", "if (!settled[q] && w < best[q]) { // @keep @bad"], py: ["if not settled[q] and d + w < best[q]:  # @keep", "if not settled[q] and w < best[q]:  # @keep @bad"] },
    "A route through p takes the time to reach p plus the last road. Comparing the road alone with the best time lets a short last road win even when the whole route is slower, and the quicker time is overwritten.",
  ),
  bug(
    "union-find",
    "union-find",
    "pattern",
    { input: { label: "0-1, 2-3, 1-3, 4-5, 5-6, 3-0, 6-4, with 8 computers", value: { cables: { nodes: 8, edges: [[0, 1], [2, 3], [1, 3], [4, 5], [5, 6], [3, 0], [6, 4]] } } } },
    "Count the groups of computers joined by cables, and list each cable that closes a loop.",
    { ts: ["parent[rb] = ra; // @join", "parent[b] = ra; // @join @bad"], py: ["parent[rb] = ra  # @join", "parent[b] = ra  # @join @bad"] },
    "Two groups join when one root goes under the other. Linking the cable's end b instead leaves b's old root a root, with the rest of its group still under it, so the groups never fully join and too many are counted.",
  ),
  bug(
    "dp-1d",
    "row",
    "pattern",
    { input: { label: "2, 7, 9, 3, 1", value: { houses: [2, 7, 9, 3, 1], coins: [1, 2, 5], amount: 11 } } },
    "Return the most money you can take from a row of houses without taking from two that stand next to each other.",
    { ts: ["const take = (i >= 2 ? best[i - 2] : 0) + money[i];", "const take = (i >= 1 ? best[i - 1] : 0) + money[i]; // @bad"], py: ["take = (best[i - 2] if i >= 2 else 0) + money[i]", "take = (best[i - 1] if i >= 1 else 0) + money[i]  # @bad"] },
    "Taking house i means skipping house i − 1, so the best to add it to is best[i − 2]. best[i − 1] may already include the house next door, and the total grows to every house added up.",
  ),
  bug(
    "dp-tables",
    "pattern",
    "pattern",
    { input: { label: ".... / .#.. / ....", value: { grid: ["....", ".#..", "...."], a: "horse", b: "ros" } } },
    "Count the ways from the top-left cell to the bottom-right one, moving only right or down and never onto a rock.",
    { ts: ["else paths[r][c] = (r > 0 ? paths[r - 1][c] : 0) + (c > 0 ? paths[r][c - 1] : 0); // @fill @changed", "else paths[r][c] = Math.max(r > 0 ? paths[r - 1][c] : 0, c > 0 ? paths[r][c - 1] : 0); // @fill @bad"], py: ["paths[r][c] = (paths[r - 1][c] if r else 0) + (paths[r][c - 1] if c else 0)  # @fill @changed", "paths[r][c] = max(paths[r - 1][c] if r else 0, paths[r][c - 1] if c else 0)  # @fill @bad"] },
    "Every way into a cell comes from above or from the left, and those are different ways, so they add up. Keeping the bigger count answers a different question, the best single choice, and every cell stays at 1.",
  ),
  bug(
    "greedy-intervals",
    "pattern",
    "pattern",
    { input: { label: "2–6, 1–3, 8–10, 9–9, 15–18", value: { bookings: [[2, 6], [1, 3], [8, 10], [9, 9], [15, 18]], coins: [1, 2, 5], amount: 11 } } },
    "Merge overlapping bookings into blocks, sorted by start, and return each block's start and end.",
    { ts: ["if (last && start <= last[1]) last[1] = Math.max(last[1], end); // @extend", "if (last && start <= last[1]) last[1] = end; // @extend @bad"], py: ["blocks[-1][1] = max(blocks[-1][1], end)  # @extend", "blocks[-1][1] = end  # @extend @bad"] },
    "Sorting by start says nothing about where bookings end: a booking that starts inside the block can end before it does. The block must keep whichever end is later, or a short booking cuts it short.",
  ),
];

/** Each bug's buggy run, by question id: a copy of the lesson's algorithm with the same change, recording a `bad` move on the changed line. */
export const bugAlgos: Record<string, Algo> = {
  "bug-arrays-big-o": arrays.stopsEarly as Algo,
  "bug-strings": strings.addsTwice as Algo,
  "bug-hashing": hashing.storesNeed as Algo,
  "bug-two-pointers": twoPointers.overlap as Algo,
  "bug-sliding-window": slidingWindow.shrinksOnce as Algo,
  "bug-binary-search": binarySearch.stuck as Algo,
  "bug-recursion": recursion.baseOne as Algo,
  "bug-backtracking": backtracking.oneDiagonal as Algo,
  "bug-linked-lists": linkedLists.followsFlipped as Algo,
  "bug-stacks-queues": stacksQueues.ignoresLeftovers as Algo,
  "bug-binary-trees": binaryTrees.takesBack as Algo,
  "bug-binary-search-trees": bst.wrongWay as Algo,
  "bug-heaps": heaps.skipsBig as Algo,
  "bug-tries": tries.leavesOnly as Algo,
  "bug-bfs-dfs": bfsDfs.noVisitedCheck as Algo,
  "bug-topological-sort": topologicalSort.noCycleCheck as Algo,
  "bug-dijkstra": dijkstra.roadAlone as Algo,
  "bug-union-find": unionFind.linksNode as Algo,
  "bug-dp-1d": dp1d.nextDoor as Algo,
  "bug-dp-tables": dpTables.keepsMax as Algo,
  "bug-greedy-intervals": greedy.setsEnd as Algo,
};
