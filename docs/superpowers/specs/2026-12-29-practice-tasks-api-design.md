# Practice task cards, PR 2: API tasks, and PR 1's leftovers

This is a short design under `2026-12-29-practice-task-cards-design.md`. Taral approved it on 29 Dec 2026 ("next").

## Intent

The APIs lessons' 65 tasks join Practice the way SQL tasks did in PR 1: once you've solved one in its lesson, it comes back as a card where you send the request again. This PR also clears PR 1's deferred minors.

## Goals

1. **API tasks become cards once solved.**
   - The solved list is the pref `api-tasks:<lesson>`. Cards are `task:<lesson>/<task>`, at level 2.
   - They share the daily new-card limit, in site order, as SQL tasks do.
2. **An API task card works like the lesson.**
   - It shows the task, the request editor (`QueryEditor` with `lang="http"`) with its starter, and Send (or Ctrl+Enter).
   - It shows the lesson's `ApiFeedbackCard` (without `onNext`) and the reply (`ExchangeList`, part `response`).
   - The shop's endpoint list (`ApiReference` with the lesson's shop options) sits behind a "Shop API" toggle.
   - Show hint, Show the solution and Skip this card work as on SQL cards.
3. **Requests are answered in the page.** The card calls `checkApiTask(task, input, direct, lesson.shop)`, the same checker and shop options the lesson and its content tests use. It needs no service worker and has no loading wait.
4. **The APIs page opens at `?task=<id>`,** with the SQL page's behaviour. Both use one helper, `takeTaskLink(tasks)`.
5. **PR 1's leftovers:**
   - **Home's index:** the Practice index Home inlines drops `questions` and `tasks`, which can be derived from `fresh`.
   - **Show the solution asks first:** the first press asks "This counts as not solved. Show it?"; only "Show it" marks the card wrong, and "Keep trying" goes back. This applies on both kinds of card.
   - **The SQL card's status line:**
     - it shows "Running…" during a retried run, not the start failure;
     - a run pressed while Postgres starts says it will run when Postgres is ready.
   - **Practice's empty state** mentions solving a task in a lesson.
   - **Tests:** the task-card describe blocks in `data.test.ts` and `ReviewSession.test.tsx` are no longer nested.

## Non-goals

- Linux task cards (PR 3).
- The service worker in cards: the Network tab is a lesson-page teaching aid.

## Anti-goals

- A card a phone can't finish.
- A card whose check differs from the lesson's.
- Home's payload growing past PR 1's 28 KB gzipped.

## Approaches

- **Answering requests in the page (chosen).** It is the reference path the content tests check, and it starts instantly.
- **Through the service worker:** this adds registration and a wait for little use in a card.

## Left to the builder

How the two task cards share their parts, and the exact copy.
