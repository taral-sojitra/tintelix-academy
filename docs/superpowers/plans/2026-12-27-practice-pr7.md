# Practice PR 7 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add 60 Practice questions for Linux, clear PR 6's three deferred minors, and steady two timing tests.

**Architecture:** Questions are TypeScript content files in `content/practice/linux/`, checked by the content tests; Linux number questions are pinned to a walkthrough step's checked printed figure, through the same `WALK_FIGURES` table as APIs.

**Tech Stack:** TypeScript, Zod, Next.js 16, React 19, idb, Vitest, Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-27-practice-pr7-design.md`

## Global Constraints

- 3 questions per Linux lesson on 3 different walkthrough steps; choice, tradeoff and order in every module; number questions only on a printed figure a walkthrough step checks.
- Permission numbers, exit statuses and cron fields are asked as choice questions, never numbers.
- No question repeats its lesson's predict step or tasks.
- Option length rules hold in every covered module. Plain English, no em dashes.
- Home and the top bar load no lesson content.
- Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`. Commits are unsigned.

## Review Focus

1. **A number question whose answer is an octal permission or an exit status**, where a near miss lands inside 25%. Tested in Task 1: WALK_FIGURES for Linux takes only `stdout` figures.
2. **A Linux question offered before its step is read.** Tested in Task 2 by `linux_practice_flow`.
3. **A question that depends on the machine's state from an earlier step** (a file made two steps back). Checked by the content-check pass in Task 6.
4. **Site order** with Linux between APIs and Microservices. Tested by the existing subject-order test once Task 2 adds questions.
5. **A question whose answer the lesson doesn't support.** Checked by the content-check pass in Task 6.

---

### Task 1: PR 6's leftovers, Linux rules, and steadier timing tests

**Files:**
- `content/practice/practice.content.test.ts`
- `packages/store/src/{index.ts,store.test.ts}`
- `apps/web/ui/practice/{data.ts,data.test.ts}`
- `apps/web/ui/dsa/DsaLessonView.test.tsx`, `apps/web/ui/api/ApiLessonView.test.tsx`

**Interfaces:**
- Produces: `WALK_FIGURES` entries for Linux as `{ step: string; stdout: true }`, the figure being `Number(step.expect.stdout.trim())`; `SLIP_CHECKED` gains `"linux"`; `COVERED.linux: string[]`.

- [ ] **Step 1: Write the failing tests.**
  - WALK_FIGURES looks the step up in APIs or Linux walkthroughs; a Linux entry's figure is its step's `expect.stdout`, read as a number.
  - "asks walkthrough-lesson questions of their own, never a predict step or a task word for word" covers APIs and Linux lessons.
  - store: a record saved with an extra field keeps it through `saveWalkStep` (spread the old record first).
- [ ] **Step 2: Run** `pnpm vitest run content/practice packages/store`. Expected: FAIL on the store test.
- [ ] **Step 3: Implement.** `saveWalkStep` starts from `...prev`; data.ts uses the own-lesson rule (`!l.home || l.home === subject`) and moves `WALK_SUBJECTS` above the doc comment; the two timing tests' `waitFor` gets `{ timeout: 5000 }` (and the DSA test a matching test timeout).
- [ ] **Step 4: Run** the same, plus `apps/web/ui`, lint and typecheck. Expected: PASS.
- [ ] **Step 5: Commit** `fix: PR 6's leftovers; rules for Linux questions; steadier timing tests`

### Task 2: Getting around (5 lessons, 15 questions)

**Files:** create `content/practice/linux/{file-system,ls-cd-pwd,mkdir-touch,cp-mv-rm,reading-files}.ts`; modify `content/practice/index.ts` (after APIs), `COVERED.linux` gains "Getting around"; add `linux_practice_flow` to `apps/web/e2e/lesson_smoke.py`: Practice has no cards before lesson 1's first question step, and offers exactly that step's question once it's reached.

Same steps as the earlier content tasks: RED coverage test, render the walkthroughs, write the questions, GREEN, lint, typecheck, smoke `linux_practice_flow`. Commit `feat(content): Practice questions for Linux Getting around`.

### Task 3: Permissions and users, and Finding and combining (6 lessons, 18 questions)

The files are `users-groups`, `chmod`, `chown`, `grep`, `find` and `pipes`. Same shape. Commit `feat(content): Practice questions for Linux Permissions and users, and Finding and combining`.

### Task 4: Processes (4 lessons, 12 questions)

The files are `processes`, `signals`, `systemd` and `cron`. Same shape. Commit `feat(content): Practice questions for Linux Processes`.

### Task 5: Shell environment, and Remote and network (5 lessons, 15 questions)

The files are `environment`, `bash-scripting`, `packages`, `ssh` and `network-tools`. Same shape. `COVERED.linux` then names all 6 modules, and `COMPLETE` gains "linux". Commit `feat(content): Practice questions for Linux Shell environment, and Remote and network`.

### Task 6: Content check, smoke and checks

- [ ] **Step 1:** Run the content-check pass with a fresh reviewer, then fix what it finds. Each lesson slip gets a test that fails first.
- [ ] **Step 2: Run the checks.**
  - full vitest, lint, typecheck
  - `next build`, plus the light-page script
  - dev server, then `practice_flow`, `practice_phone_options`, `light_pages_skip_engine`, `home_start_here`, `linux_practice_flow`, `api_practice_flow`, `linux_subject`, `linux_walkthrough`, `linux_tasks` and `linux_module1` to `linux_module6`
  - screenshots of a Linux card at 1440×900 and 390×844

  Expected: all clean.
- [ ] **Step 3: Commit** the fixes: `fix(content): content-check findings for Linux`
