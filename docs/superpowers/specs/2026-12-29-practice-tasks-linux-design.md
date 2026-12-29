# Practice task cards, PR 3: Linux tasks

A short design under `2026-12-29-practice-task-cards-design.md` (the three-PR plan: SQL in #183, APIs in #184, Linux here). Taral approved it on 29 Dec 2026 ("next").

## Intent

Linux tasks a learner has solved in a lesson come back as Practice cards, solved again in the lesson's own simulated shell. That closes the task-cards work: every task in the SQL, API and Linux lessons can come back for review.

## Goals

1. **A solved Linux task joins Practice.** The lesson saves solved tasks in the pref `linux-tasks:<lesson>`. Each becomes the card `task:<lesson>/<task>` at level 2, shares the daily new-card limit, and sits in site order after its lesson's walkthrough questions. That covers all 81 tasks in the 20 lessons.
2. **The card works like the lesson's task:**
   - It shows "Task · <lesson title>", the prompt, Show hint, and Show the solution (which asks first, as on SQL and API cards).
   - It has a status line and the lesson's terminal, with the task's starter at the prompt.
   - It shows "Start this task over", the lesson's feedback card, and a "Files" toggle (closed at first) showing the lesson's file view.
3. **One machine per card, kept for the whole card.** The machine is built fresh from the lesson's start state when the card appears. Commands build on each other, so `cd /tmp`, then `pwd`, works as in the lesson. "Start this task over" builds a fresh machine and doesn't unmark the card.
4. **Marking:**
   - The first whole command that the lesson's check passes marks the card right, with that command as the answer.
   - A line at the `>` prompt joins the lines before it, and the command is checked once it's whole. A line that answers a program's question finishes that command, so it is checked, as in the lesson. (This replaces the first version of this line, which said such a line wasn't checked: the card must check as the lesson does.) An empty line is never checked, in the lesson or on the card.
   - Show the solution, once confirmed, puts the solution at the prompt and marks the card wrong.
   - Wrong commands, the hint, Ctrl+C, Ctrl+D and Ctrl+L count for nothing.
5. **Links:** the Linux lesson page reads `?task=<id>` through `ui/taskLink.ts`, as the SQL and API pages do. The card's "Go to the lesson task" opens `/linux/<lesson>?task=<id>`.
6. **Wording:**
   - Practice's empty state says a SQL, API or Linux task brings a card.
   - The size test from PR 2 is renamed: it bounds Home's index at 22 KB, leaving headroom under PR 1's 28 KB. (This is PR 2's deferred minor.)

## Non-goals

- The lesson's Breakdown panel on the card. It is a learning aid, and a review card tests recall.
- New tasks or checks: the lessons' tests already cover them.

## Anti-goals

- A card that marks a right command wrong because it checks differently from the lesson. The card calls the lesson's `checkShellTask` with the lesson's start state.
- Sideways page scroll on a 390 px phone, even with long output such as `ls -l` or `ps aux`.
- Home's inlined Practice index growing past 22 KB gzipped.

## Approaches

- **The lesson's terminal and check, per command (chosen).** This is the lesson's own engine, so it can't disagree with the lesson. Multi-step work (`cd`, then `ls`) works as learners met it.
- **One input and a Run button that runs the whole answer on a fresh machine, as the API card does.** Rejected: Linux tasks are checked per command against a machine that keeps its state, so a card shaped differently could mark differently.
- **One machine shared by every Linux card in a session.** Rejected: the parent design says each card starts fresh, as each task does in its lesson.

## The how, as decided

- **Content:** `LinuxTaskContent { subject: "linux"; lessonId; slug; title; task: ShellTask; start?: ShellLesson["start"] }` joins the `TaskCardContent` union. The pref prefix is `linux-tasks:`.
- **The card:** a new `LinuxTaskCard` that reuses `Terminal`, `ShellFeedbackCard`, `FileView` and `treeView`, plus PR 2's `TaskHelp`, `TaskVerdict` and `useTaskCardFocus`. It needs no engine cache: building a machine takes about a millisecond.
- **The session:** `ReviewSession` picks the card by subject (sql, api, linux). The Practice page loads `shell.css`.

## Left to the builder

The card's layout inside the Practice style, the exact status wording, and the phone CSS.
