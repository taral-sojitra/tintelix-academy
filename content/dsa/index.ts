import type { Algo } from "@tintelix/dsa";
import type { DsaLesson } from "@tintelix/schema";
import * as arraysAlgos from "./arrays-big-o/algo";
import { arraysBigO } from "./arrays-big-o/lesson";
import { listings as arraysListings } from "./arrays-big-o/listings";
import * as bfsDfsAlgos from "./bfs-dfs/algo";
import { bfsDfs } from "./bfs-dfs/lesson";
import { listings as bfsDfsListings } from "./bfs-dfs/listings";
import * as backtrackingAlgos from "./backtracking/algo";
import { backtracking } from "./backtracking/lesson";
import { listings as backtrackingListings } from "./backtracking/listings";
import * as bstAlgos from "./bst/algo";
import { bst } from "./bst/lesson";
import { listings as bstListings } from "./bst/listings";
import * as binarySearchAlgos from "./binary-search/algo";
import { binarySearch } from "./binary-search/lesson";
import { listings as binarySearchListings } from "./binary-search/listings";
import * as binaryTreesAlgos from "./binary-trees/algo";
import { binaryTrees } from "./binary-trees/lesson";
import { listings as binaryTreesListings } from "./binary-trees/listings";
import * as hashingAlgos from "./hashing/algo";
import { hashing } from "./hashing/lesson";
import { listings as hashingListings } from "./hashing/listings";
import * as heapsAlgos from "./heaps/algo";
import { heaps } from "./heaps/lesson";
import { listings as heapsListings } from "./heaps/listings";
import * as howToSolveAlgos from "./how-to-solve/algo";
import { howToSolve } from "./how-to-solve/lesson";
import { listings as howToSolveListings } from "./how-to-solve/listings";
import * as topoAlgos from "./topological-sort/algo";
import { topologicalSort } from "./topological-sort/lesson";
import { listings as topoListings } from "./topological-sort/listings";
import * as dijkstraAlgos from "./dijkstra/algo";
import { dijkstra } from "./dijkstra/lesson";
import { listings as dijkstraListings } from "./dijkstra/listings";
import * as unionFindAlgos from "./union-find/algo";
import { unionFind } from "./union-find/lesson";
import { listings as unionFindListings } from "./union-find/listings";
import * as dp1dAlgos from "./dp-1d/algo";
import { dp1d } from "./dp-1d/lesson";
import { listings as dp1dListings } from "./dp-1d/listings";
import * as dpTablesAlgos from "./dp-tables/algo";
import { dpTables } from "./dp-tables/lesson";
import { listings as dpTablesListings } from "./dp-tables/listings";
import * as greedyAlgos from "./greedy-intervals/algo";
import { greedyIntervals } from "./greedy-intervals/lesson";
import { listings as greedyListings } from "./greedy-intervals/listings";
import * as spottingAlgos from "./spotting-patterns/algo";
import { spottingPatterns } from "./spotting-patterns/lesson";
import { listings as spottingListings } from "./spotting-patterns/listings";
import * as wordLadderAlgos from "./word-ladder/algo";
import { wordLadder } from "./word-ladder/lesson";
import { listings as wordLadderListings } from "./word-ladder/listings";
import * as triesAlgos from "./tries/algo";
import { tries } from "./tries/lesson";
import { listings as triesListings } from "./tries/listings";
import * as twoPointersAlgos from "./two-pointers/algo";
import { twoPointers } from "./two-pointers/lesson";
import { listings as twoPointersListings } from "./two-pointers/listings";
import * as linkedListsAlgos from "./linked-lists/algo";
import { linkedLists } from "./linked-lists/lesson";
import { listings as linkedListsListings } from "./linked-lists/listings";
import * as recursionAlgos from "./recursion/algo";
import { recursion } from "./recursion/lesson";
import { listings as recursionListings } from "./recursion/listings";
import * as slidingWindowAlgos from "./sliding-window/algo";
import { slidingWindow } from "./sliding-window/lesson";
import { listings as slidingWindowListings } from "./sliding-window/listings";
import * as stacksQueuesAlgos from "./stacks-queues/algo";
import { stacksQueues } from "./stacks-queues/lesson";
import { listings as stacksQueuesListings } from "./stacks-queues/listings";
import * as stringsAlgos from "./strings/algo";
import { strings } from "./strings/lesson";
import { listings as stringsListings } from "./strings/listings";

/** Every written DSA lesson, in teaching order. */
export const dsaLessons: DsaLesson[] = [howToSolve, arraysBigO, strings, hashing, twoPointers, slidingWindow, binarySearch, recursion, backtracking, linkedLists, stacksQueues, binaryTrees, bst, heaps, tries, bfsDfs, topologicalSort, dijkstra, unionFind, dp1d, dpTables, greedyIntervals, spottingPatterns, wordLadder];

/** Each lesson's algorithms (by export name) and listings (by key), keyed by lesson slug. */
export const dsaCode: Record<string, { algos: Record<string, Algo>; listings: Record<string, { ts: string; py: string }> }> = {
  "how-to-solve": { algos: howToSolveAlgos as Record<string, Algo>, listings: howToSolveListings },
  "arrays-big-o": { algos: arraysAlgos as Record<string, Algo>, listings: arraysListings },
  strings: { algos: stringsAlgos as Record<string, Algo>, listings: stringsListings },
  hashing: { algos: hashingAlgos as Record<string, Algo>, listings: hashingListings },
  "two-pointers": { algos: twoPointersAlgos as Record<string, Algo>, listings: twoPointersListings },
  "sliding-window": { algos: slidingWindowAlgos as Record<string, Algo>, listings: slidingWindowListings },
  "binary-search": { algos: binarySearchAlgos as Record<string, Algo>, listings: binarySearchListings },
  recursion: { algos: recursionAlgos as Record<string, Algo>, listings: recursionListings },
  backtracking: { algos: backtrackingAlgos as Record<string, Algo>, listings: backtrackingListings },
  "linked-lists": { algos: linkedListsAlgos as Record<string, Algo>, listings: linkedListsListings },
  "stacks-queues": { algos: stacksQueuesAlgos as Record<string, Algo>, listings: stacksQueuesListings },
  "binary-trees": { algos: binaryTreesAlgos as Record<string, Algo>, listings: binaryTreesListings },
  "binary-search-trees": { algos: bstAlgos as Record<string, Algo>, listings: bstListings },
  heaps: { algos: heapsAlgos as Record<string, Algo>, listings: heapsListings },
  tries: { algos: triesAlgos as Record<string, Algo>, listings: triesListings },
  "bfs-dfs": { algos: bfsDfsAlgos as Record<string, Algo>, listings: bfsDfsListings },
  "topological-sort": { algos: topoAlgos as Record<string, Algo>, listings: topoListings },
  dijkstra: { algos: dijkstraAlgos as Record<string, Algo>, listings: dijkstraListings },
  "union-find": { algos: unionFindAlgos as Record<string, Algo>, listings: unionFindListings },
  "dp-1d": { algos: dp1dAlgos as Record<string, Algo>, listings: dp1dListings },
  "dp-tables": { algos: dpTablesAlgos as Record<string, Algo>, listings: dpTablesListings },
  "greedy-intervals": { algos: greedyAlgos as Record<string, Algo>, listings: greedyListings },
  "spotting-patterns": { algos: spottingAlgos as Record<string, Algo>, listings: spottingListings },
  "word-ladder": { algos: wordLadderAlgos as Record<string, Algo>, listings: wordLadderListings },
};

export { dsa } from "./subject";
export { LEETCODE, leetcodeUrl, type LeetCodeProblem } from "./leetcode";
export { FIFTY, LISTS, type FiftyEntry, type ListName } from "./fifty";
export { WHICH_PATTERN, WHICH_PATTERN_START, type Answer, type PatternQuestion } from "./which-pattern";
export { BITS_CARD, INPUT_SIZES } from "./patterns";
export { DSA_PAGES, isDsaPage, type DsaPageSlug } from "./pages";
