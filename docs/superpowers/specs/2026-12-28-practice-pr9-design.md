# Practice PR 9: SQL, part 2, and PR 8's leftovers

A short design under the Practice design (`2026-12-27-practice-design.md`) and PR 8's (`2026-12-28-practice-pr8-design.md`), whose rules for SQL questions carry over. Taral approved this on 28 Dec 2026 ("next").

## Intent

This PR finishes SQL in Practice. It covers Changing data, Defining tables, Indexes and performance, Databases in real apps, and Designing tables, and then marks SQL complete. It also clears PR 8's two deferred minors.

## Goals

1. **69 new questions:** 3 for each of the 23 lessons in those five modules.
   - 3 different walkthrough steps per lesson, each linked. No question repeats a step's prediction or a task, or gives away a task's answer.
   - Choice, tradeoff and order questions in every module.
   - Number questions only on a figure a step checks against the database: rows, a numeric first-row cell, queries sent, or rows read. Each is pinned by test, and its likely slips are checked outside the margin. Where a likely slip can't be kept out, the question becomes a choice.
   - A question after a data change uses the figures as they stand at its step.
   - Option length rules; plain English, no em dashes.
2. **SQL is marked complete:** every SQL lesson must have its questions.
3. **PR 8's leftovers:**
   - A "rows read" figure must sit on a step whose scene is the meter.
   - hav-dupes queries an imagined table, not the shop's customers, whose email is unique.

## Non-goals

DSA questions, new question types, and changes to SQL lessons beyond slips the content check finds.

## Anti-goals

As before: no question the lesson doesn't support, no margin that accepts the mistake tested, no question offered before its step is read, no lesson content on Home or in the top bar.

## Approaches

- **One PR for the remaining five modules (chosen):** 69 questions, the size of APIs or Linux.
- Two smaller PRs: more fixed cost for little gain.

## The how, as decided

- Questions live in `content/practice/sql/<slug>.ts`. The delete lesson's id is `sql-delete`.
- Two fresh content reviewers split the questions, before the whole-branch review.

## Calls left to the builder

- Any lesson slip the content check finds is fixed in its lesson, with a test that pins it.
