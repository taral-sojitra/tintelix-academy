# Practice PR 8: SQL, part 1, and PR 7's leftovers

A short design under the Practice design (`2026-12-27-practice-design.md`) and PR 6's (`2026-12-27-practice-pr6-design.md`), whose rules for walkthrough-lesson questions carry over. Taral approved this on 28 Dec 2026 ("next").

## Intent

SQL joins Practice. It has 51 lessons in 10 modules, so it comes in two PRs of a size one reviewer can read closely. This is the first: Reading rows, Summarising, Combining tables, Subqueries and sets, and Window functions. The PR also clears PR 7's cheap deferred minors.

## Goals

1. **84 new questions:** 3 for each of the 28 lessons in those five modules.
   - 3 different walkthrough steps per lesson, each linked. No question repeats a step's prediction or a task, or gives away a task's answer.
   - Choice, tradeoff and order questions in every module.
   - **Number questions** only where a step checks the figure against the real database: its row count (`expect.rows`), a numeric cell of its first row (`expect.first`), the queries the app sends (`expect.requests`) or the rows a query reads (`expect.read`). A test pins each one to that step, which is also its linked step. Its likely slips are listed and checked outside the margin.
   - Option length rules; plain English, no em dashes.
   - SQL's questions follow the site's subject order: after Microservices, before DSA.
2. **PR 7's leftovers:**
   - The word-for-word check covers SQL lessons too.
   - A comment says the saved-place fix on the APIs and Linux task pages depends on its line order.
   - The two saved-place race tests wait for the saved progress to be read, not a fixed number of ticks.
   - Replay on the DSA player gets the same fix as answering a question. Pressed in the instant the last move is drawn, it no longer leaves playback paused on move 1.

## Non-goals

The other five SQL modules (next PR), new question types, and changes to SQL lessons beyond slips the content check finds.

## Anti-goals

As before: no question the lesson doesn't support, no margin that accepts the mistake tested, no question offered before its step is read, no lesson content on Home or in the top bar.

## Approaches

- **Two PRs for SQL (chosen):** 84 then 69 questions, each about the size of APIs or Linux.
- One PR of 153: a single fixed cost of checks, but one content reviewer can't read 153 questions closely.

## The how, as decided

- Questions live in `content/practice/sql/<slug>.ts`. Lesson ids are `sql-<slug>`.
- SQL is marked complete only in the next PR. Until then, the content tests cover the five modules by name.
- A fresh content reviewer reads each walkthrough beside its questions before the whole-branch review.

## Calls left to the builder

- Any lesson slip the content check finds is fixed in its lesson, with a test that pins it.
