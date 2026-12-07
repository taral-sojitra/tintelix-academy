# SQL guided walkthroughs: design

The approved design lives in two Claude Docs: the HLD's "SQL expansion: 51 lessons in 10 modules" (under "SQL: 21 lessons in 5 modules") and the LLD's section 13, "SQL guided walkthroughs". This note pins what the code follows and records the calls made when the build started.

## Intent

Our 21 SQL lessons miss 30 topics that Well-Structured Queries (57 lessons) covers, and teach with prose where that course teaches with guided walkthroughs. The expansion adds the 30 topics as new lessons (51 in 10 modules) and gives every lesson a walkthrough of 6 to 12 steps before its tasks. Each step shows three panels: the database (the step's query replayed clause by clause), the result, and the app screen a shop would build from it. Steps carry a tag: concept, query, predict, watch-out, data-change or pattern.

Results are never typed by hand. Every step runs on the learner's PGlite, and the content checks fail a lesson whose text disagrees with its real result.

## Build order (LLD §13)

1. The engine and lesson 1, "How an app talks to a database".
2. The other scenes (plan, meter, lanes, rewind), lesson setup and `page_views`.
3. One pull request per module, 1 to 10: walkthroughs for its existing lessons plus its new ones. Module 10's makes `walk` required and removes `explain`.

## Calls made at the start of the build (PR 1)

- **Features arrive with the first lesson that uses them.** The LLD's PR 1 list includes savepoints, `Db.query` parameters and the requests scene's per-row `each`. Lesson 1 needs none of them, so they land with transactions (module 6) and with SQL injection and N+1 (module 9). The same goes for the App panel's `report` and `form` kinds, which arrive with modules 2 and 6. Cost if wrong: those PRs grow slightly.
- **The requests scene sends the step's own `sql`.** There's no separate `first` field, since it would always repeat `sql`. Module 9 adds `each`.
- **Prediction UI is SQL's own.** The LLD moves the DSA `PredictCard` to a shared folder. That card is changed in open PRs #136 and #138, so SQL gets its own small `StepPredict` instead, with the same focus rule, and no move. Cost if wrong: two similar components until they're merged later.
- **No events are sent.** The LLD mentions `step_viewed` and `prediction_made` "as DSA sends them", but the app has no event pipeline yet, and DSA sends none either.
- **The client queue stays first in, first out.** The walkthrough fetches one step ahead. Steps take milliseconds, so a task run waits at most for one step.
- **Arrow keys move steps only when focus is in the walkthrough or on the page itself**, never in the editor, an input or the task list.
- **A failing step** (a watch-out that errors on purpose) gets no replay. Its Database panel shows the tables the step names, as a snapshot.
- **Existing lessons keep their `buildsOn`** until their module's PR, except SELECT, which now builds on lesson 1. New stubs use the HLD's builds-on, so nothing points at a lesson that isn't built.
