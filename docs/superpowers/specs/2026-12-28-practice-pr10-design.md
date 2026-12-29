# Practice PR 10: DSA questions, and PR 9's leftovers

A short design under the Practice design (`2026-12-27-practice-design.md`). The question rules from earlier PRs carry over. Taral approved this on 28 Dec 2026 ("Next").

## Intent

This PR adds the DSA questions to Practice, which makes every subject in the question bank complete. It also clears what PR 9 left: the SQL task page's race and five deferred minors.

## Goals

1. **72 new questions:** 3 for each of the 24 DSA lessons, in the four existing types.
   - **Placement:**
     - Each question is on a different step of its lesson, and is linked to that step.
     - No question is on a "Your turn" (practice) or recap step.
     - No question repeats its step's prediction or gives away a prediction's answer.
   - **Types:** every module has a choice, a tradeoff and an order question. Number questions are optional.
   - **What they ask:** each question is about its own lesson's idea: why it works, what it costs, when it breaks, and the trap on the lesson's pattern card. "Which pattern fits this problem?" across lessons is left to the later spot-the-pattern question type.
   - **Number questions, pinned by test:** the answer is one of these, on its own step:
     - the count a run takes on the step's preset (`runCounts`), which the step's text quotes;
     - a figure the step's text states.
   - **Number margins:** likely slips are listed and checked outside the 25% margin. Where a likely slip can't be kept out, the question becomes a choice.
   - **Code in questions:** lessons switch between TypeScript and Python, so a question uses words, or code that reads the same in both. A test catches tokens that belong to only one language.
   - **Style:** option length rules; plain English, no em or en dashes.
2. **DSA is marked complete:** every DSA lesson must have its questions.
3. **A browser check:** a DSA question unlocks once its step is reached, and its review link opens the lesson at that step (`/dsa/<slug>#<step>`).
4. **PR 9's leftovers:**
   - **The SQL task page race:** saved progress that arrives after the learner has typed, run or picked a task leaves them where they are, as on the APIs and Linux pages. Saved solved tasks merge with any solved since.
   - **A missing test:** on the APIs page, a learner who hasn't acted still jumps to their first unsolved task when saved progress loads.
   - **A stray comment:** remove the one left in SLIPS.
   - **The TRUNCATE step:** it no longer says "at once" twice.
   - **The DELETE "gone" step:** it says a DELETE that matches nothing removes 0 rows without an error.
   - **ins-select-rows:** its slips are `[1, 2, 15]`.

## Non-goals

- The later DSA question types: trace, spot the pattern, find the bug, guided solve.
- DSA prediction cards.
- Changes to DSA lessons beyond slips the content check finds.

## Anti-goals

As before:
- no question the lesson doesn't support;
- no margin that accepts the mistake tested;
- no question offered before its step is read;
- no question that needs one language's syntax to read.

## Approaches

- **One PR for all 24 lessons (chosen).** 72 questions, about PR 9's size.
- **Two PRs:** more fixed cost for little gain.

## The how, as decided

- **Files:** questions live in `content/practice/dsa/<slug>.ts`. Binary search trees live in `bst.ts`, with lesson id `dsa-binary-search-trees`. They are registered in `content/practice/index.ts` under module headers.
- **Number pins:** `DSA_FIGURES` in the content test pins each DSA number question to `{ step, run }` (the count from `runCounts` on the step's preset, and the step's text quotes `{<run>Steps}`) or to `{ step, text }` (the figure in the step's text).
- **Review:** two fresh content reviewers split the questions, before the whole-branch review.

## Calls left to the builder

- Any lesson slip the content check finds is fixed in its lesson, with a test that pins it.
- How the SQL page replays the stage when the learner keeps their own task at load.
