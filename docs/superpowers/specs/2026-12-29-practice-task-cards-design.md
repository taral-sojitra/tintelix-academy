# Practice: task cards (query, request, command)

This is a short design under the Practice design (`2026-12-27-practice-design.md`), covering step 3 of its order of PRs. Taral approved it on 29 Dec 2026 ("Next").

## Intent

The SQL, API and Linux lessons end in tasks: write the query, send the request, run the command. After this work, tasks you have solved come back as Practice cards. You solve them again with the lesson's own engine, so a skill you used once gets reviewed like the facts the bank questions test.

## Goals

1. **A task becomes a card once you have solved it in its lesson.**
   - The lessons already remember solved tasks: the prefs `sql-tasks:<lesson>`, `api-tasks:<lesson>` and `linux-tasks:<lesson>`.
   - A solved task joins Practice as a new card within the daily new-card limit, shared with bank questions, in site order. That includes tasks solved before this ships.
   - Unsolved tasks stay in the lesson.
2. **A task card works like the lesson:**
   - It shows the task, the editor with the task's starter, and Run (or Ctrl+Enter).
   - It shows the result and the lesson's own feedback. Wrong runs don't count against you.
   - "Show hint" shows the hint and doesn't count against you.
   - Solving it is marked right. "Show the solution" puts the solution in and marks the card wrong.
   - Once marked, the card shows the lesson's solution and a "Go to the lesson task" link.
3. **Lessons open at a task:** the three task pages read `?task=<id>`. It opens that task even if saved progress would pick another, and is dropped from the address once read, as `?step=` is.
4. **Task cards are cards like any other:**
   - ids are `task:<lesson>/<task>`, at level 2;
   - they count in due counts, the Home card, "Practise anyway", a topic's session and topic mastery.
5. **Engines load only when needed:**
   - The SQL database starts only when a session first shows a SQL task, with a loading line while it boots.
   - Each card starts fresh from its lesson's setup or start state, as each task does in the lesson.

## Non-goals

- Counting a lesson solve as a Practice review.
- The DSA question types, which come next in the Practice plan.
- New task content: tasks are already checked by the lessons' own tests.

## Anti-goals

- A card a learner can't finish on a phone.
- A card that marks a right answer wrong because the engine differs from the lesson's.
- A session that loads the SQL database when it has no SQL task.

## Approaches

- **When a task joins Practice:**
  - **Once solved (chosen).** Practice reviews what you've met.
  - **Once the walkthrough is finished, solved or not:** this puts new learning into review.
- **How it ships:**
  - **Three PRs by engine (chosen):** task cards and SQL first (190 tasks), then APIs (65), then Linux (81).
  - **One PR:** too big to review well.

## The how, as decided

- **The SQL card** reuses the lesson's `SqlClient` (with the lesson's setup and transactions), `QueryEditor`, `FeedbackCard` and `ResultTable`. A session keeps one client per lesson and stops them when it ends.
- **Marking is the card's own.** The engine says pass or fail, and the session records `correct` as reported, with the final text as the answer.

## Left to the builder

The card's layout within the Practice style, exact wording, and the shape of the session's engine cache.
