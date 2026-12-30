# Practice: DSA question types, PR 3 — Find the bug

DSA question types ship in four PRs: Spot the pattern (#186), Trace (#187), **Find the bug (this PR)**, Guided solve. Taral approved this design on 30 Dec 2026 ("Next").

## Intent

Train debugging by reading: the learner sees a lesson's own code with one line wrong, picks the line, then watches the run go wrong. HLD: "Find the bug: if instead of while in a monotonic stack, BFS that marks nodes visited too late, or recursion without a visited set. The learner picks the faulty line, then watches the run go wrong." LLD §12: "A bug question's buggy run must reach one of its bad lines on its preset, then either return something other than the correct run's result or stop at the frame limit. The build checks which."

## Goals

1. **The card ("DSA · <topic>", titled "Find the bug").**
   - It says what the code should do (the prompt), then one input and its right answer, like a failing test: "On 1, 3, 4, 6 → 8 it should return null." It doesn't say what the buggy code returns.
   - The code shows in the learner's language (TypeScript or Python, the lessons' `dsa.lang` pref). Every non-blank line is a button; on a phone, long lines scroll inside the code box, never the page.
   - Once picked: "Right: line 4." or "Not quite: it's line 4.", with the line the learner picked, the fix (the wrong line struck, the right line under it) and why.
   - Then the run plays on the lesson's picture, from the first move on the changed line, with Back, Next and "To the end". The code lights the line that ran.
   - It ends with "It returns X; the right answer is Y." (values written in the shown language) or "Stopped after 400 moves: this would never finish."
2. **21 bugs, one per lesson 2–22,** each the lesson's own code with one changed line (never a missing line, since that can't be tapped):

| Lesson | Bug |
|---|---|
| Arrays and Big O | the loop stops one window early |
| Strings | adds the second word's letters instead of taking them away |
| Hashing | stores what it needs, not what it saw |
| Two pointers | `lo <= hi` uses one number twice |
| Sliding window | `if` instead of `while` when shrinking |
| Binary search | `lo = mid` loops forever |
| Recursion | the base case returns 1 |
| Backtracking | checks one diagonal only |
| Linked lists | moves on with `curr.next` after rewiring it |
| Stacks and queues | ignores leftover brackets |
| Binary trees | takes from the back of the queue |
| Binary search trees | turns the wrong way |
| Heaps | skips the big numbers |
| Tries | a word counts only where a branch ends |
| BFS and DFS | never checks whether a cell was already reached |
| Topological sort | drops the cycle check |
| Dijkstra | compares the road, not the total |
| Union-find | links the node, not its root |
| 1D dynamic programming | adds the next-door house |
| DP tables | keeps the bigger count instead of adding |
| Greedy and intervals | sets the end instead of keeping the later one |

   Lessons 1 (the method), 23 (spotting patterns) and 24 (already a bug hunt) have none. A bug that doesn't work on its lesson's code or inputs is swapped for another one-line bug in the same lesson, as a ruling.
3. **Where they show.** A bug is a bank question (`q:bug-<slug>`, level 2) on the step that shows its code (the step's run is the bug's run), unlocked when the learner reaches it and linking back to it. It is a card of its topic: it counts toward that topic's mastery and comes up in its topic's session. No separate drill, since the topic isn't the answer.
4. **Build checks,** for every bug:
   - its lesson, run and step exist, and the step shows that run;
   - each language's change is found exactly once, changes exactly one line, and that line, and only it, carries the `bad` mark; the fixed line reads differently from the wrong one;
   - its input is valid for the lesson (a lesson preset, or its own input with a label);
   - the buggy run reaches the bad line, then returns something other than the correct run's result or stops at the 400-move limit;
   - every line the buggy run lights exists in both changed listings;
   - unless it stops, both changed listings (TypeScript and Python) run and return what the buggy run returns;
   - one bug for each lesson 2–22; the prompt and why are language-neutral and don't quote the changed code.
5. **PR 2's deferred minors:**
   - the backfill shares one run per store, so two loads can't record an answer twice;
   - a saved answer that isn't one of the prediction's options is ignored;
   - a junk language pref falls back to TypeScript, and the DSA cards read the session's store;
   - "Show the code" scrolls to the lit line;
   - the card's loading message is announced (`role="status"`);
   - the stage loses its second frame on the card;
   - the giveaway list loses its repeated comment and catches "memo" and "recurse" again;
   - the paused-frame notes of BST search and backtracking stop giving their answer away.

## Non-goals

- Guided solve (PR 4); honest "Which line runs next?" questions.
- Bugs that need two changed lines, or a missing line.
- Running code the learner writes.

## Anti-goals

- **A bug whose code doesn't do what the card says it does.** Every changed listing is run (both languages) unless it loops forever.
- **A card that gives its line away:** by the prompt, a code comment, the eyebrow, or a line that looks different from its neighbours.
- **Home's Practice data passing the 16 KB test,** or Home loading any DSA code.

## Approaches

- **Bank questions with a changed lesson listing (chosen).** Each bug names the lesson run and a one-line change per language; the card applies it. The learner meets code they've read, and every check reuses the lesson's own runs and listings. Costs a buggy copy of the lesson's algorithm per bug, for the picture.
- **Whole buggy listings per bug.** Simpler to apply, but duplicates every listing twice and drifts from the lesson's code.
- **Reuse the lessons' buggy runs** (no base case, late marking, the local BST check). Recall rather than reading, and only five lessons have one.

## The how, as decided

- **Data:** a bank question of type `bug` with `run`, `preset` or `input` (`{ label, value }`), `change: { ts: [from, to], py: [from, to] }` (`to` carries the `@bad` mark), `algo` (the buggy algorithm's name) and `why`. The buggy algorithms live beside the bugs in the practice content and record frames with the tracer like any lesson run, with a `bad` site on the changed line.
- **Marking:** the answer is `"<lang>:<line>"`; it is right when the line is the bad line in that language.
- **The card** loads with `next/dynamic` like the trace card, with the same stand-in when its code fails to load.

## Left to the builder

The card's layout and copy within the rules above; each bug's input, prompt and why; the notes of the buggy runs.
