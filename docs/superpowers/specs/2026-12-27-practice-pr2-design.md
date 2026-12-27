# Practice PR 2: System Design modules 2–8, and the leftovers from PR 1

A short design under the Practice design (`2026-12-27-practice-design.md`), which stays the authority for every rule not restated here. Taral approved this on 27 Dec 2026 ("Next").

## Intent

Learners who have finished System Design's concept lessons get plenty to review, and every question is right when it ships. PR 1 shipped the Practice section with module 1's 12 questions; this PR adds modules 2–8 and clears the six small issues PR 1's review left.

## Goals

1. **78 new questions:** 3 for each of the 26 lessons in modules 2–8 (Scaling out, Speed, Data storage, Consistency, Messaging and reliability, Services, Staying up).
   - Each lesson's 3 questions test 3 different steps and link back to them.
   - Each module uses all four types: choice, trade-off, number, order.
   - Every number answer matches the lesson's model to the answer's precision, and names a common wrong answer (`trap`) that the 25% margin marks wrong.
   - Every question explains why, in plain English, with no em dashes.
2. **The six leftovers from PR 1's review:**
   1. New questions come in site order: subject, module, lesson, then step.
   2. A clock change never brings a card back the same day: a card's due date is never before the next local midnight.
   3. The end of a session says when the next card is due.
   4. Cards whose question or prediction no longer exists are left out of everything: due, next card, mastery, the weakest topic and topic sessions.
   5. The session has a heading, the end screen takes the focus, and the top bar's Practice tab leaves a session and shows the overview.
   6. Each topic's button is named for its topic ("Practise Caching"), and the number box's label includes its unit.

## Non-goals

- Case studies (modules 9–13): PR 3.
- Other subjects' questions, interactive question types, DSA types, accounts: later PRs, as the Practice design orders them.

## Anti-goals

- A question whose marked answer the lesson doesn't support, or whose margin accepts the mistake it tests.
- Home loading lesson content again (the leftover fixes must not pull content into the top bar or Home).

## Approaches

- **Two PRs for the rest of System Design (chosen):** modules 2–8 here (78 questions), case studies next (87). Each is small enough to write and check carefully.
- One PR for all 55 lessons: 165 questions is too many to check well at once.
- One PR per module: seven small PRs, each with the same fixed cost of checks and review.

## The how, as decided

- Questions live where module 1's do: `content/practice/system-design/<lesson-slug>.ts`, registered in `content/practice/index.ts`.
- **A content-check pass by a fresh reviewer** reads each lesson's steps beside its questions and flags any answer the lesson doesn't support, before the usual whole-branch review.
- The branch builds on `practice-pr1` (PR #173), which should merge first.

## Calls left to the builder (recorded as made)

- The site order comes from the subject list (`subjects`): subject, then module, then lesson, then the question's step index; questions on the same step keep file order.
- The top bar tells an open session to close with a browser event from a tiny module, so the top bar loads nothing from Practice.
- The end screen reads the next due date once the session's saves have finished.
- The session heading reads "Card 1 of 3".
