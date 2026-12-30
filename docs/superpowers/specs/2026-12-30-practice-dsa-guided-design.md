# Practice: DSA question types, PR 4 — Guided solve

DSA question types ship in four PRs: Spot the pattern (#186), Trace (#187), Find the bug (#188), **Guided solve (this PR)**. Taral approved this design on 30 Dec 2026 ("Next").

## Intent

Practise the method lesson 1 teaches, end to end, on a real problem. HLD: "Guided solve: one problem through the six steps as checkpoints. The learner picks the right restatement, the questions that matter, an edge case's output, the brute force's time and the pattern, puts shuffled code lines in order, then traces an example. It ends with 'Now solve it on LeetCode'." LLD §12: "Every answer that comes from an algorithm is recomputed from a real trace at build time."

## Goals

1. **One card, seven checkpoints** ("DSA · <topic>", titled "Guided solve: <problem>"), with "Step N of 7: <name>". Each checkpoint is answered once and gets instant feedback (right or not, and why) before "Next step".

| # | Checkpoint | The learner | The answer |
|---|---|---|---|
| 1 | Restate | picks the right restatement of 3 | written |
| 2 | Clarify | picks the 2 questions of 4 that matter | written |
| 3 | Examples | picks what it should return for an edge case | the lesson's edge preset, from the real run |
| 4 | Brute force | picks its time from 4 | written; equal to the lesson's slow run's time where it has one |
| 5 | Pattern | picks the pattern from 4 lesson topics | the lesson itself |
| 6 | Code | puts 4–6 shuffled lines back in order, inside the rest of the lesson's code, in their language | the lesson's code, three lines either side of the block; the build runs every other order, in both languages, and each must fail or be listed as working too |
| 7 | Test | picks what it returns on a small example | the real run, which then plays on the lesson's picture with Back, Next and To the end |

2. **The end:** "5 of 7 right: you missed Clarify and Code." and "Now solve it on LeetCode: <title>", linking the lesson's problem from its practice list.
3. **Marking:** right for spaced review only when all seven are right. Values and code follow the learner's language (the `dsa.lang` pref); options are shuffled by card and day.
4. **21 guided solves, one per lesson 2–22,** each on the lesson's own problem and code (`q:guided-<slug>`, level 3), on the lesson's "Your turn" step (`practice`): unlocked there, linking there, counted toward the topic, in the daily review like other cards.
5. **Build checks,** for every guided solve:
   - its run and edge preset exist, the preset is an edge case, and its problem is in the lesson's practice list and the LeetCode registry;
   - every written answer is one of its options; Clarify has two distinct answers; the pattern's misses are three other lessons from 2–22;
   - the edge and test answers come from the real run, and their wrong options differ from it and from each other; the test input is valid for the lesson;
   - the brute force answer equals the lesson's slow run's time where it has one;
   - the code block is 4–6 distinct, non-blank lines, and every other order of them fails a lesson preset, the test input or a check-only input, in TypeScript and Python (each run time-limited, so an order that loops forever counts as failing; a TypeScript order with a strict type error the code as written doesn't have fails too). An order that is correct in general is listed as working too, and the card accepts it with "Right: this order works too.";
   - all text is language-neutral (the existing TypeScript/Python rule).
6. **PR 3's deferred minors:** the two pointers bug prompt ("two numbers at different positions") and its first bad frame's marks; "1 ways"; the fix lines wrap; a load-failure test for the bug card; whys can't quote the changed line; five bug inputs show their values (BST, binary search, BFS, union-find, tries).

## Non-goals

- New problems with new code: each guided solve uses its lesson's problem, so every answer can be checked against real code.
- A code runner, or partial credit for spaced review.
- Clicking on the picture to answer the trace (a choice instead).

## Anti-goals

- **A checkpoint with two right answers,** above all a code order that also works.
- **A card that can't be finished on a phone:** every checkpoint fits 390 px; long code lines scroll inside their box.
- **Home's Practice index passing 16 KB gzipped,** or Home loading DSA code.

## Approaches

- **The lesson's own problem (chosen).** Reuses its run, presets and listings, so edge, test and code answers are checked against real code; the guided solve reviews the lesson through the method.
- **New problems per lesson.** Truer "solve it fresh" practice, but each needs new algorithms and listings in two languages: a lesson's worth of work per card.
- **Seven separate cards per lesson.** Simpler cards, but 147 cards would flood the queue and lose the end-to-end flow.

## The how, as decided

- **Data:** a bank question of type `guided`: `run`, `leetcode`, and `restate`, `clarify`, `edge { preset, wrong, why }`, `brute`, `pattern { misses, why }`, `code { ts: [from, to], py: [from, to] }`, `test { input | preset, wrong }`. `@tintelix/content` resolves it (`dsaGuidedCard`) with the computed answers and the listings.
- **Marking:** the card marks itself and passes its seven answers with the result, as task cards do.
- **The card** loads with `next/dynamic`, with the same stand-in when it fails to load; its run player is shared with the bug card.

## Left to the builder

Layout and copy within the rules above; each guided solve's text, wrong options and code block.
