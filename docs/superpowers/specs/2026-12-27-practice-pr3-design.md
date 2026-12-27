# Practice PR 3: System Design case studies (modules 9–13), and the leftovers from PR 2

A short design under the Practice design (`2026-12-27-practice-design.md`) and PR 2's (`2026-12-27-practice-pr2-design.md`), whose rules for questions carry over unchanged. Taral approved this on 27 Dec 2026 ("Next").

## Intent

System Design is complete in Practice: every one of its 59 lessons has questions. This PR also clears what PR 2's review left, including two slips in lesson text.

## Goals

1. **87 new questions:** 3 for each of the 29 case studies in modules 9–13 (the method and the classics; social and real time; media and files; data pipelines; money and orders).
   - Same rules as PR 2:
     - 3 different steps per lesson, each linked;
     - all four types in each module;
     - number answers matched to the lesson's model, each with a `trap` that the 25% margin marks wrong;
     - the right option at most 1.5× the longest wrong one, and the longest at most half the time in each module;
     - plain English, no em dashes.
2. **PR 2's leftovers:**
   1. Ctrl, Cmd, Shift or middle-clicking the top bar's Practice tab doesn't close a session in the current tab.
   2. The number box's label reads naturally, in the form "Your answer (unit)", with spoken forms for short units: "Your answer (percent)", "(milliseconds)", "(seconds)", "(gigabytes)", "(per second)"; count units as written, such as "Your answer (requests)".
   3. The CDN round-trip question gives the 20 ms of server time its answer includes.
   4. Option order changes from day to day, so the right answer doesn't sit in the same place at every review; within a day, and for a card already on screen, it stays put.
   5. The daylight-saving test restores the time zone properly; "Next card" wording is tested in all three forms (tomorrow, in N days, a date) and on the Practice page; `due.ts` describes its order correctly.
3. **Two lesson slips:**
   - the distributed transactions recap says two-phase commit holds locks for 40 ms (it shows the saga's 20 ms today);
   - the Bloom filters recap says 0.82% of missing keys get a false "maybe" (not that a maybe is wrong 0.82% of the time).

## Non-goals

Other subjects' questions, interactive question types, DSA types, accounts: later, as the Practice design orders them.

## Anti-goals

As PR 2: no question the lesson doesn't support, no margin that accepts the mistake tested, no question that disagrees with its linked step, no lesson content on Home or in the top bar.

## Approaches

- **One PR for all five case-study modules (chosen):** 87 questions, about PR 2's size, which worked well with a content-check pass.
- Split by module: more PRs, each with the same fixed cost of checks and reviews.

## The how, as decided

- Questions live in `content/practice/system-design/<lesson-slug>.ts`, as before.
- A fresh content reviewer reads each case study beside its questions before the whole-branch review.

## Calls left to the builder (recorded as made)

- The day seed is the local date (`YYYY-MM-DD`) at the moment a card mounts, held for the card's life, so a card on screen at midnight doesn't reorder.
- The two lesson slips are fixed in the step text (and a model output where the figure needs one), with model or step tests asserting the new figures.
