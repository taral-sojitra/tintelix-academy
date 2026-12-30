# Practice DSA PR 3: Find the bug — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 21 Find the bug cards (one per DSA lesson 2–22): pick the changed line in a lesson's code, then watch the buggy run go wrong; plus PR 2's deferred minors.

**Architecture:** A bug is a bank question (`type: "bug"`) naming a lesson run and a one-line change per language. `@tintelix/content` resolves it (`dsaBugCard`) into changed listings, the bad line per language, the fix, the input and the right answer. Practice gives it its own card kind, marked against the bad line, and `ReviewSession` loads `DsaBugCard` on demand.

**Tech Stack:** Next.js 16, React 19, zod, Vitest, the DSA tracer and stage, Python 3 for listing checks, Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-30-practice-dsa-bugs-design.md`

## Global Constraints

- One changed line per bug, in each language; `to` carries `@bad` (TS `// @bad`, Python `# @bad`).
- Ids `bug-<lesson slug>`, level 2, `step` = the step that shows the bug's run.
- End copy: "It returns X; the right answer is Y." / "Stopped after 400 moves: this would never finish."
- Prompts and whys language-neutral (the existing TypeScript/Python rule).
- Home's Practice index < 16,000 B gzipped.
- Commits unsigned; never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md`, `apps/web/e2e/__pycache__`.

## Review Focus

1. Switching language after answering: the verdict's line number, the picked line and the fix follow the shown language.
2. An endless bug (binary search): the end says it stopped; Back/Next/To the end work over 400 frames; no listing is run for it.
3. A 390 px phone: the pick list's long lines scroll inside the code box, the page stays 390 px wide, and every line is a tap target.
4. Home's index under 16 KB with 21 more entries; Home loads no bug code.
5. Giveaways: no comment, prompt, eyebrow or run label points at the changed line.

---

### Task 1: The bug type, its resolution and its build checks, with the two pointers bug

**Files:**
- Modify: `packages/schema/src/practice.ts`, `packages/practice/src/index.ts`, `content/index.ts`, `content/practice/index.ts`
- Create: `content/practice/dsa/bugs.ts`, `content/practice/dsa/bug-algos/*.ts`, `content/practice/bugs.content.test.ts`

**Interfaces:**
- Produces: `Question` type `bug` (`run`, `preset?`, `input?: { label, value }`, `change: { ts: [string, string]; py: [string, string] }`, `algo`, `why`); `bugQuestions: Question[]`; `bugAlgos: Record<string, Algo>`; `dsaBugCard(id: string): DsaBugCard | null` with `DsaBugCard { id, lessonId, slug, run, prompt, why, label, input, expected, algo, listings: { ts; py } (changed, raw), lines: Record<Lang, { bad: number; wrong: string; right: string }> }`; `patchListing(src, from, to): string`.

- [ ] **Step 1: Write the failing checks** in `bugs.content.test.ts`: every bug resolves; the change is found once, one line differs, `bad` is on that line only, wrong ≠ right; the input is valid; the buggy trace emits `bad` and then stops or returns ≠ the correct run's result; emitted sites are marked in both listings; unless stopped, the TS listing (`runTsListing`) and Python listing (`runPyListing`, when python3 is present) return the buggy result; the step's run is the bug's run; the prompt and why don't quote the change. Plus a `dsaBugCard` unit check for two pointers (bad line 4 in both languages, expected `null`).
- [ ] **Step 2: Run, expect FAIL** (`pnpm vitest run content/practice/bugs.content.test.ts`).
- [ ] **Step 3: Implement** the schema type, `mark`'s `bug` case (throws: marked by its card), `patchListing`, `dsaBugCard`, the two pointers bug and its buggy algorithm.
- [ ] **Step 4: Run, expect PASS**, plus `content/practice` and `packages/schema`.
- [ ] **Step 5: Commit.**

### Task 2: The other 20 bugs

**Files:** `content/practice/dsa/bugs.ts`, `content/practice/dsa/bug-algos/*.ts`, `content/practice/bugs.content.test.ts`

- [ ] **Step 1: Failing test:** one bug for each lesson 2–22 (ids `bug-<slug>` for the 21 slugs).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Add the bugs** in module batches; each must pass Task 1's checks. A bug that can't is swapped in its lesson and ledgered as a ruling.
- [ ] **Step 4: Run, expect PASS** (with python3).
- [ ] **Step 5: Commit** (one per batch).

### Task 3: Practice wiring

**Files:** `apps/web/ui/practice/data.ts`, `QuestionCard.tsx`, `ReviewSession.tsx`, tests `data.test.ts`, `ReviewSession.test.tsx`, `due.test.ts`

**Interfaces:** `CardContent` gains `{ kind: "bug"; bug: DsaBugCard }`; `isRight` for bug: answer `"<lang>:<line>"` equals that language's bad line.

- [ ] **Step 1: Failing tests:** `toSessionCard("q:bug-two-pointers")` is a bug card on its step with its topic; `isRight` takes `"ts:4"` and `"py:4"`, not `"ts:5"` or a number; a bug card is a fresh entry at its step and in its topic's cards; the Home index stays < 16,000 B.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement**; `ReviewSession` routes `bug` to a `next/dynamic` `DsaBugCard` with the load-failure stand-in.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit.**

### Task 4: The card

**Files:** Create `apps/web/ui/practice/DsaBugCard.tsx`, `DsaBugCard.test.tsx`; modify `practice.css`

- [ ] **Step 1: Failing tests:** for all 21 bugs, the card shows the prompt, "On <label> it should return <expected>", and one button per non-blank line; a tap passes `"<lang>:<n>"`; answered right/wrong shows the verdict with the bad line, the picked line, the fix and why; the run starts on the first `bad` frame with that line lit; Back/Next/To the end move frames; the end shows the returned and right values, or the 400-move stop for binary search; switching to Python moves the verdict to Python's line; values are written per language (`null`/`None`, `true`/`True`).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit.**

### Task 5: PR 2's deferred minors

**Files:** `apps/web/ui/practice/record.ts`, `DsaFrameCard.tsx`, `ReviewSession.tsx`, `practice.css`, `apps/web/ui/dsa/CodePanel.tsx`, `content/practice/practice.content.test.ts`, `content/dsa/bst/algo.ts`, `content/dsa/backtracking/algo.ts`, tests beside each

- [ ] **Step 1: Failing tests:** two backfills at once add one attempt; prefs 7, -1, 1.5 add none; a `dsa.lang` of "rust" shows TypeScript; revealing covered code scrolls to the lit line; the loading stand-in has `role="status"`; "memo" and "recurse" are caught; the two paused notes don't contain their answers.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement**; drop `.px-dsa-stage`'s border, background and padding.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit.**

### Task 6: Smoke flows

**Files:** `apps/web/e2e/lesson_smoke.py`

- [ ] **Step 1:** `dsa_bug_card_flow` and `dsa_bug_card_phone`: reach two pointers' code step, find the bug card in Practice, tap a wrong line, see the verdict and fix, step the run to the end and read "It returns"; the phone keeps 390 px.
- [ ] **Step 2:** Run with the earlier DSA and Practice flows; expect all ok.
- [ ] **Step 3: Commit.**

## Final checks

`timeout 590 pnpm vitest run`, `pnpm -w run lint`, `pnpm typecheck`, `(cd apps/web && pnpm build)`, light pages, the smoke flows above plus `dsa_prediction_cards_flow`, `dsa_pattern_drill_flow`, `practice_flow`, `home_start_here`. Expected: all pass.
