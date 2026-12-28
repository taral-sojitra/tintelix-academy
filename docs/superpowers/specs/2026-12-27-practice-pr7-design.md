# Practice PR 7: Linux, and PR 6's leftovers

A short design under the Practice design (`2026-12-27-practice-design.md`) and PR 6's (`2026-12-27-practice-pr6-design.md`), whose rules for walkthrough-lesson questions carry over. Taral approved this on 27 Dec 2026 ("Next").

## Intent

Linux joins Practice: every one of its lessons gets questions, unlocked as the walkthrough is read (PR 6 wired the Linux walkthrough to save its step). The PR also clears PR 6's three deferred minors and steadies two timing tests that each timed out once under a full run.

## Goals

1. **60 new questions:** 3 for each of Linux's 20 lessons, in modules Getting around, Permissions and users, Finding and combining, Processes, Shell environment, and Remote and network.
   - 3 different walkthrough steps per lesson, each linked; no question repeats its lesson's predict step or a task.
   - Choice, tradeoff and order in every module. Number questions only where a walkthrough step checks the printed figure (`expect.stdout` holding a number, such as a line count). A test pins each one to that step, which is also its linked step, and its likely slips are listed and checked outside the margin.
   - Permission numbers (644, 755), exit statuses and cron fields are always choice questions: they sit inside each other's 25% margin or aren't quantities.
   - Option length rules; plain English, no em dashes.
   - Linux must have every module covered. Its questions follow the site's subject order: after APIs, before Microservices.
2. **PR 6's leftovers:**
   - The "no repeats" check covers every walkthrough subject with questions (APIs and Linux), and its name says it catches word-for-word copies.
   - Saving a walkthrough step keeps every other field of the record.
   - Practice data code: "own lesson" uses the same rule as the content tests, and the walkthrough subjects' list sits above `practiceIndex`'s doc comment.
3. **Two timing tests** that each timed out once under a full run (the DSA view's mid-run step, the APIs page's thrown check) get more time to wait.

## Non-goals

SQL questions, new question types, changes to the Linux lessons beyond slips the content check finds.

## Anti-goals

As before: no question the lesson doesn't support, no margin that accepts the mistake tested, no question offered before its step is read, no lesson content on Home or in the top bar.

## Approaches

- **One PR for all of Linux (chosen):** 60 questions, the same size as APIs.
- Split by module: more PRs with the same fixed cost of checks and reviews.

## The how, as decided

- Questions live in `content/practice/linux/<slug>.ts`. Lesson ids are `linux-<slug>`.
- The branch builds on `practice-pr6` (PR #178), which should merge after #177.
- A fresh content reviewer reads each walkthrough beside its questions before the whole-branch review.

## Calls left to the builder

- Any lesson slip the content check finds is fixed in its lesson, with a test that pins it.
