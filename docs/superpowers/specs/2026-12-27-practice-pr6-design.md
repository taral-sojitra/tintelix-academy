# Practice PR 6: APIs, walkthrough progress, and PR 5's leftovers

A short design under the Practice design (`2026-12-27-practice-design.md`) and PR 2's (`2026-12-27-practice-pr2-design.md`), whose rules for questions carry over except where this says otherwise. Taral approved this on 27 Dec 2026 ("Next", choosing option A: unlock by walkthrough progress).

## Intent

APIs joins Practice: every one of its lessons gets questions, and they unlock as the learner reads the walkthrough. The PR also clears the four minors PR 5's final review deferred.

## Goals

1. **Walkthrough progress unlocks APIs questions (option A).**
   - Today an APIs lesson saves how many tasks are done, while Practice compares that with walkthrough step positions.
   - The lesson page also records the furthest walkthrough step reached.
   - Practice unlocks a walkthrough lesson's question once that step is reached.
   - A lesson whose tasks are all done counts as walked to the end, since the walkthrough comes before the tasks. That covers learners who finished before this change.
   - Tasks-done progress, which Home and the subject pages show, is unchanged.
   - SQL and Linux lessons use the same walkthrough shape, so the same rule serves them when their questions come.
2. **60 new questions:** 3 for each of APIs' 20 lessons, in modules HTTP basics, Designing REST APIs, Security, Reliability and Beyond REST.
   - 3 different walkthrough steps per lesson, each linked.
   - No question repeats its lesson's own predict step or tasks.
   - **Types:** choice, tradeoff and order in every module. Number questions only where a walkthrough step checks the figure against the practice shop (an item count or a header value). A test pins each one to that step, and its likely slips are listed and checked outside the margin.
   - Status codes are always choice questions: 400 and 404 sit inside a 25% margin.
   - Option length rules; plain English, no em dashes.
   - APIs must have every module covered. Questions follow the site's subject order: System Design, Networks, APIs, then Microservices.
3. **PR 5's leftovers:**
   - The slip check rejects an empty slip list.
   - "Own lesson" means one whose home is this subject (unset or equal), not just unset.
   - The "a before a live number" scans ignore case and also read scene tiles and control readouts; the four spots that escape today are reworded.
   - The saga orchestrator-or-choreography question links to the choreography step.

## Non-goals

SQL and Linux questions, new question types, changing what Home's progress shows.

## Anti-goals

As PR 2: no question the lesson doesn't support, no margin that accepts the mistake tested, no question that disagrees with its linked step, no lesson content on Home or in the top bar. Also: no APIs question offered before its step has been read.

## Approaches

- **A, unlock by walkthrough step (chosen):** questions follow reading progress, like every other subject.
- B, unlock when the walkthrough is finished: simpler, but someone who stops halfway gets none.
- C, unlock on opening the lesson: simplest, but asks about steps not yet read.

## The how, as decided

- Questions live in `content/practice/apis/<slug>.ts`. Lesson ids are `api-<slug>`.
- The branch builds on `practice-pr5` (PR #177), which should merge first.
- A fresh content reviewer reads each lesson beside its questions before the whole-branch review.

## Calls left to the builder

- Where the walkthrough step is stored (beside tasks progress, not in place of it).
- Any lesson slip the content check finds is fixed in its lesson, with a test that pins it.
