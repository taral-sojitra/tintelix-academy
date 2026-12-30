# Practice DSA PR 4: Guided solve — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 21 guided solves (one per DSA lesson 2–22), each one card with seven checkpoints through the six steps on the lesson's own problem; plus PR 3's deferred minors.

**Architecture:** A guided solve is a bank question (`type: "guided"`). `@tintelix/content` resolves it (`dsaGuidedCard`) with answers computed from the lesson's real run and its listings. Practice gives it its own card kind; the card marks itself. `@tintelix/dsa/check` gains `otherOrders`, which runs every other order of a block of listing lines in both languages, time-limited.

**Tech Stack:** Next.js 16, React 19, zod, Vitest, node:vm, Python 3, the DSA tracer and stage, Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-30-practice-dsa-guided-design.md`

## Global Constraints

- Ids `guided-<lesson slug>`, level 3, step `practice`.
- Checkpoint names: Restate, Clarify, Examples, Brute force, Pattern, Code, Test.
- End copy: "N of 7 right" (+ "you missed …" when any), "Now solve it on LeetCode: <title>".
- Code block 4–6 lines; each permutation run time-limited.
- Text language-neutral; Home index < 16,000 B gzipped.
- Commits unsigned; never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md`, `apps/web/e2e/__pycache__`.

## Review Focus

1. A code order that also works (equal lines, independent statements): the build must catch it in both languages.
2. Switching language mid-card, above all during the code checkpoint: the block, the answer and the verdict stay in one language.
3. A 390 px phone through all seven checkpoints: long code lines scroll inside their box; the page stays 390 px wide.
4. The end: the summary names the missed checkpoints; the card's result is all-or-nothing; the LeetCode link is the lesson's problem.
5. A permutation that loops forever or recurses without end must fail, not hang the build.

---

### Task 1: The guided type, its resolution, the order check and its build checks, with two pointers

**Files:** `packages/schema/src/practice.ts`, `packages/practice/src/index.ts`, `packages/dsa/src/check.ts` (+ test), `content/index.ts`, `content/practice/index.ts`, `content/practice/dsa/guided.ts`, `content/practice/guided.content.test.ts`, `content/practice/practice.content.test.ts`

**Interfaces:** Produces `Question` type `guided`; `guidedQuestions`; `dsaGuidedCard(id): DsaGuidedCard | null` (`edge.right`, `test.right`, `pattern.options` (topics, own first), `code[lang] { lines, from, to }`, `leetcode { slug, title }`, `algo` and `input` for the test's run); `otherOrders(code, lang, from, to, cases): number[][]` (the orders, other than the given one, whose listing returns each case's answer).

- [ ] Failing tests: `otherOrders` finds a swappable pair and an infinite loop counts as failing (both languages); `dsaGuidedCard("guided-two-pointers")` resolves; per guided solve, every check in the spec's §5.
- [ ] Implement; PASS; commit.

### Task 2: The other 20 guided solves

- [ ] Failing test: one per lesson 2–22, in lesson order. Add in batches; each passes Task 1's checks; a block with another working order is moved (ruling). Commit per batch.

### Task 3: Practice wiring

- [ ] Failing tests: `toSessionCard("q:guided-two-pointers")` is a `guided` card on `practice` at level 3; `isRight` refuses (the card marks itself); `answerCard` with `given` keeps the seven answers; the index offers it at its step.
- [ ] Implement; PASS; commit.

### Task 4: The card, and a run player shared with the bug card

**Files:** create `apps/web/ui/practice/DsaGuidedCard.tsx` (+ test), `RunPlayer.tsx`; modify `DsaBugCard.tsx`, `ReviewSession.tsx` (+ test), `practice.css`

- [ ] Failing tests: for all 21, the seven checkpoints in order with their options; feedback and why after each; Clarify needs two picks; Code shows the block shuffled, moves lines up and down, and is right only in the original order; Test plays the run; the end names misses, links LeetCode and passes all-or-nothing with the answers; language switching; ReviewSession routes it with the stand-in.
- [ ] Implement; PASS (bug card tests still pass); commit.

### Task 5: PR 3's deferred minors

- [ ] Failing tests for each; implement; PASS; commit.

### Task 6: Smoke

- [ ] `dsa_guided_card_flow` and `dsa_guided_card_phone`; run with the DSA and Practice flows; commit.

## Final checks

`timeout 590 pnpm vitest run`, `pnpm -w run lint`, `pnpm typecheck`, `(cd apps/web && pnpm build)`, light pages, the smoke flows plus `dsa_bug_card_flow`, `dsa_prediction_cards_flow`, `dsa_pattern_drill_flow`, `practice_flow`, `home_start_here`. Expected: all pass.
