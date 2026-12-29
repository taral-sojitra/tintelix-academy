# Practice task cards, PR 3 (Linux) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Linux tasks solved in a lesson come back as Practice cards, solved again in the lesson's simulated shell.

**Architecture:** A new `LinuxTaskCard` reuses the lesson's `Terminal`, `checkShellTask`, `ShellFeedbackCard` and `FileView`, with PR 2's shared `TaskParts`. Each card holds one machine built from the lesson's start state. `data.ts` adds `LinuxTaskContent` and the `linux-tasks:` pref, so solved tasks join the deck through the existing index. The Linux lesson page reads `?task=` through `ui/taskLink.ts`.

**Tech Stack:** Next.js 16, React 19, TypeScript, Vitest (jsdom, fake-indexeddb), `@tintelix/shell`, `@tintelix/content`, Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-29-practice-tasks-linux-design.md` (under `2026-12-29-practice-task-cards-design.md`)

## Global Constraints

- Card id `task:<lessonId>/<taskId>`, level 2 (`TASK_LEVEL`); pref prefix `linux-tasks:`.
- The card checks with `checkShellTask(task, shell, result, lesson.start)`, exactly as `ShellLessonView` does.
- One machine per card, from `createShell(lesson.start ?? {})`. "Start this task over" builds a fresh one and never unmarks.
- Home's index (`practiceIndex()`) stays under 22,000 B gzipped, with keys `cards`, `fresh`, `walk`.
- No page-wide sideways scroll at 390 px.
- Commits are unsigned (`git -c commit.gpgsign=false commit`). Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`.

## Review Focus

1. **A command typed over several lines at the `>` prompt:** the whole command is checked once it's complete and is recorded as the answer. A line answering a program's question finishes that command and is checked, as in the lesson (the Task 1 ruling). Tested in Task 1.
2. **Start this task over after the card is marked:** the card stays marked, and the machine is fresh (back at the lesson's starting folder). Tested in Task 1.
3. **All 81 solutions, each typed at the card's prompt:** each one marks the card right, with every lesson's own start state. That covers sudo, ssh, cron's `sleep`, apt and the scripts. Tested in Task 1.
4. **A session with only a Linux card:** it never starts a SQL database. Tested in Task 2.
5. **Long output on a 390 px phone** (`ls -l`, `ps aux`): it scrolls inside the terminal, not the page. Checked by the phone smoke flow in Task 4.

---

### Task 1: The Linux task card

**Files:**
- Create: `apps/web/ui/practice/LinuxTaskCard.tsx`
- Create: `apps/web/ui/practice/LinuxTaskCard.test.tsx`
- Modify: `apps/web/ui/practice/data.ts` (type only: `LinuxTaskContent`, added to `TaskCardContent`)
- Modify: `apps/web/ui/practice/ReviewSession.tsx` (pick the card by subject)

**Interfaces:**
- Produces: `export interface LinuxTaskContent { subject: "linux"; lessonId: string; slug: string; title: string; task: ShellTask; start?: ShellLesson["start"] }`, and `export type TaskCardContent = SqlTaskContent | ApiTaskContent | LinuxTaskContent`.
- Produces: `export function LinuxTaskCard({ content, result, onResult }: { content: LinuxTaskContent; result: CardResult | null; onResult: (correct: boolean, answer: string) => void })`.
- Consumes: `TaskHelp`, `TaskVerdict` and `useTaskCardFocus` from `./TaskParts`; `Terminal` from `../shell/Terminal`; `ShellFeedbackCard`; `FileView`; and `createShell`, `checkShellTask` and `treeView` from `@tintelix/shell`.

- [ ] **Step 1: Write the failing tests** in `LinuxTaskCard.test.tsx`, under `describe("a Linux task card")`. Build content straight from `linuxLessons`, e.g. `{ subject: "linux", lessonId: l.id, slug: l.slug, title: l.title, task: t, start: l.start }`. Type with `fireEvent.change(input, …)` and press `fireEvent.keyDown(input, { key: "Enter" })`, where input is `getByRole("textbox", { name: "Command" })`.
  - **"shows the task, the terminal with its starter, and the lesson's idle feedback":**
    - the eyebrow is `Task · One tree, starting at /`;
    - the input value is `"cd /tmp"`;
    - the status reads `"Ready: press Enter to run the command at the prompt."`;
    - the text "Run a command in the terminal to check it." is present.
  - **"shows the lesson's feedback on a wrong command without marking the card":** with file-system task 1, run `cd /tmp`. Then:
    - the status reads `"Not solved yet: the feedback below says why."`;
    - `.fb` is present;
    - `onResult` is not called.
  - **"keeps one machine for the card: cd, then pwd, solves the task":** run `cd /tmp`, then `pwd`. Then:
    - `onResult` is called with `(true, "pwd")`;
    - the status reads `"That command solves the task."`.
  - **"checks a command typed over several lines once it's whole, and records it whole":** use bash-scripting task 2. Run `for f in ~/shop/data/*.csv; do`; `onResult` is not called. Run `wc -l < "$f"; done`. Then `onResult` is called with `(true, 'for f in ~/shop/data/*.csv; do\nwc -l < "$f"; done')`.
  - **"passes every Linux task's solution typed at its card's prompt":** loop over every lesson and task, rendering, running the solution and unmounting. Expect `onResult` to be called with `(true, t.solution)`. Expect a count of 81.
  - **"Start this task over gives a fresh machine and keeps the mark":** solve with `cd /tmp && pwd`, then click "Start this task over". Then:
    - `onResult` has been called once;
    - running `pwd` prints the lesson's starting folder (`createShell(start).home()`, not `/tmp`), checked in `.term-log`;
    - the input value is the starter again.
  - **"shows the files behind a Files toggle":** `details.px-files` exists and isn't open, and its summary text is `Files`.
  - **"asks before Show the solution marks the card wrong; Keep trying marks nothing":** this mirrors the API card test. "Show it" calls `onResult(false, t.solution)`, and the input value becomes the solution.
  - **"Ctrl+C on an empty prompt marks nothing":** `onResult` is not called.
- [ ] **Step 2: Run them to see them fail.** Run `timeout 300 pnpm vitest run apps/web/ui/practice/LinuxTaskCard.test.tsx`. Expected: FAIL, because `./LinuxTaskCard` can't be resolved.
- [ ] **Step 3: Implement.** Write `LinuxTaskCard` and add the type to `data.ts`.
  - Keep the machine in a ref, plus `entries`, `feedback`, `typed` and `draft` in state. Copy `submit`, `interrupt` and `eof` from `ShellLessonView`, without the Breakdown `parts`.
  - The answer is the whole command: `typed` plus the line when the shell was waiting for `more`.
  - Mark at most once (the `marked` ref, as on the API card), and only while `mounted`.
  - "Start this task over" builds a fresh machine, clears entries and feedback, and puts the starter back.
  - Use `TaskHelp`; `giveUp` sets the draft to the solution and marks it wrong.
  - Show `ShellFeedbackCard` with no `onNext`, and the Files view as `<details className="px-files"><summary>Files</summary><FileView rows={treeView(shell.active(), shell.active().fs.changes)} /></details>`.
  - In `ReviewSession`, pick the card by `task.subject`: sql → `SqlTaskCard`, api → `ApiTaskCard`, linux → `LinuxTaskCard`.
- [ ] **Step 4: Run them to see them pass.** Run the same command. Expected: PASS, 9 tests.
- [ ] **Step 5: Commit.** `feat(practice): a Linux task card, solved again in the lesson's shell`.

### Task 2: Solved Linux tasks join the deck

**Files:**
- Modify: `apps/web/ui/practice/data.ts` (`TASK_PREFS.linux`, `taskCards` from `linuxLessons`, `taskIndex` by subject)
- Modify: `apps/web/ui/practice/data.test.ts`
- Modify: `apps/web/ui/practice/ReviewSession.test.tsx`
- Modify: `apps/web/ui/practice/PracticeView.tsx` (empty-state copy) and its test, if one pins the copy
- Modify: `apps/web/app/practice/page.tsx` (import `../../ui/shell/shell.css`)

**Interfaces:**
- Consumes: `LinuxTaskContent` and `LinuxTaskCard` from Task 1.
- Produces: `toSessionCard("task:<linux lesson>/<task>")`, giving a card with `subject` "linux", level 2, and `href` `/linux/<slug>?task=<id>`.

- [ ] **Step 1: Write the failing tests.**
  - **`data.test.ts`, describe "solved Linux tasks in Practice":**
    - **"offers a solved Linux task as a new card, linking to /linux/<slug>?task=":** set the pref `linux-tasks:linux-file-system` to `["go-to-tmp"]`. Then:
      - `fresh` ids are `["task:linux-file-system/go-to-tmp"]`;
      - `countDue` is 1;
      - the card matches `{ level: 2, href: "/linux/file-system?task=go-to-tmp" }`, and its subject is "linux".
    - **"makes a Linux task card carry its lesson's start state":** use a lesson with `start`. The card's `task.start` equals `lesson.start`.
  - **`data.test.ts`, the size test, renamed:** "keeps Home's index under 22 KB gzipped, headroom under PR 1's 28 KB, with every API and Linux task in it". It also asserts that the `linux-tasks:` fresh entries number 81.
  - **`ReviewSession.test.tsx`, describe "a review session with a Linux task card":**
    - **"runs a Linux task card, records its mark, and starts no database":** pass `makeSqlClient={make}`, where `make = vi.fn()`. Run the solution at the prompt. Then:
      - `.px-verdict b` reads "Solved.";
      - the link href is `/linux/file-system?task=go-to-tmp`;
      - the attempts equal `[["task:linux-file-system/go-to-tmp", true]]`;
      - `make` is not called.
  - **The empty-state copy:** if a test pins it, update it to the new copy.
- [ ] **Step 2: Run them to see them fail.** Run `timeout 300 pnpm vitest run apps/web/ui/practice/data.test.ts apps/web/ui/practice/ReviewSession.test.tsx`. Expected: FAIL, because `fresh` is empty for the Linux pref and `toSessionCard` returns null.
- [ ] **Step 3: Implement.**
  - Add `TASK_PREFS.linux = "linux-tasks:"`.
  - Add the Linux entries to `taskCards`, carrying `start` when the lesson has one.
  - Rewrite `taskIndex` to find the lesson through a subject → lessons map.
  - Change the empty-state copy to: "Answer a prediction in a SQL, API or Linux lesson, reach a step that has Practice questions, or solve a task in a SQL, API or Linux lesson, and its card turns up here."
  - Import `shell.css` on the Practice page.
- [ ] **Step 4: Run them to see them pass.** Run the same command, plus `apps/web/ui/practice`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(practice): solved Linux tasks join the deck`.

### Task 3: ?task= opens a Linux lesson at that task

**Files:**
- Modify: `apps/web/ui/shell/ShellLessonView.tsx`
- Modify: `apps/web/ui/shell/ShellLessonView.store.test.tsx`

**Interfaces:**
- Consumes: `takeTaskLink(tasks)` and `showTasks()` from `../taskLink`.

- [ ] **Step 1: Write the failing tests** in the store test, mirroring `ApiLessonView.store.test.tsx`'s `?task=` tests.
  - **"opens the task a ?task= link names, over saved progress, and drops it from the address":** set the address to `/linux/file-system?task=which-linux#x` and saved progress to `["go-to-tmp"]`. Expect:
    - "Task 3 of 4";
    - `location.search` to be `""` and `location.hash` to be `"#x"`.
  - **"ignores a ?task= link naming no task":** the page opens at the saved task, and the parameter is dropped.
- [ ] **Step 2: Run them to see them fail.** Run `timeout 300 pnpm vitest run apps/web/ui/shell/ShellLessonView.store.test.tsx`. Expected: FAIL, because the page shows "Task 2 of 4".
- [ ] **Step 3: Implement.** In the load effect, call `takeTaskLink(lesson.tasks)`. If it returns 0 or more, set `acted.current = true`, call `setCurrent(linked)` and call `showTasks()`, as `ApiLessonView` does.
- [ ] **Step 4: Run them to see them pass.** Run the same command. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(linux): ?task= opens a lesson at that task`.

### Task 4: Smoke flows and the phone

**Files:**
- Modify: `apps/web/e2e/lesson_smoke.py` (add `linux_task_cards_flow` and `linux_task_cards_phone`, registered after `api_task_cards_phone`)
- Modify: `apps/web/ui/practice/practice.css` (phone fixes, only if the flows need them)

- [ ] **Step 1: Write the flows.**
  - **`linux_task_cards_flow`:**
    1. Solve file-system task 1 in the lesson, with `cd /tmp && pwd` at the prompt.
    2. Practice then shows the one card, whose eyebrow is "Task · One tree, starting at /".
    3. The starter `cd /tmp` gets `.fb` and no verdict.
    4. `pwd` gives "Solved.".
    5. The link is `/linux/file-system?task=go-to-tmp`. It opens "Task 1 of 4", and the URL loses `?task=`.
  - **`linux_task_cards_phone`:** at 390×844, seed `linux-tasks:linux-processes` with its first task through IndexedDB, as `/tmp/fr13/phone_check.py` does. Then:
    1. Start review and run `ps aux` (wide output), then open Files.
    2. Assert `document.documentElement.scrollWidth == 390`.
    3. Assert the `.term` scrolls sideways inside itself: `scrollWidth > clientWidth` is allowed, and the page stays 390.
- [ ] **Step 2: Run them on the dev server.** Run `timeout 580 python3 /tmp/smk/run.py http://localhost:3123 linux_task_cards_flow linux_task_cards_phone`. Expected: both `ok`. If not, fix the cause (CSS in `practice.css`), not the assertion.
- [ ] **Step 3: Check every card on a phone.** Run a 390 px check of all 81 Linux cards, on the model of `/tmp/fr13/phone_check.py`, with page width 390 and every solution solving.
- [ ] **Step 4: Commit.** `test(e2e): solved Linux tasks come back as Practice cards`.

## Final checks (before the review package)

- Run `timeout 590 pnpm vitest run`, `pnpm -w run lint` and `pnpm typecheck`. Expected: all exit 0.
- Run `(cd apps/web && timeout 590 pnpm build)` and `python3 /tmp/x/light.py`. Expected: exit 0, and the light pages are clean.
- Run the smoke flows `linux_task_cards_flow`, `linux_task_cards_phone`, `api_task_cards_flow`, `sql_task_cards_flow`, `practice_flow` and a Linux lesson flow. Expected: all `ok`.
