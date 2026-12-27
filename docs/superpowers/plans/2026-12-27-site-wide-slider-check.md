# Site-wide slider check Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Run the Microservices slider check over every slider lesson (System Design, Networks, Microservices) and fix what it finds.

**Architecture:**
- The sweep moves from `apps/web/ui/lesson/microservices-guard.test.ts` to `apps/web/ui/lesson/lesson-guard.test.ts` and covers all `lessons`.
- Its plural check becomes general: "1" followed by a word ending in s, or by a describing word and then a word ending in s.
- Text templates gain `{name:one|many}`, which prints `one` when the output shows as "1" and `many` otherwise, so a sentence keeps its noun and still reads right at 1.
- Custom widgets choose the word in code.

**Tech Stack:** TypeScript, Vitest (jsdom).

**Spec:** the user's choice "Site-wide check: run the new Microservices slider check over all System Design and Networks lessons and fix what it finds" (2026-12-27). The method is the guard from PR #171.

## Global Constraints

- Entering a step resets inputs to `defaults ⊕ step.model`, so the sweep varies only the step's own sliders: every combination of {min, the step's value, max}, plus every position of each slider.
- `{name:one|many}` picks by the formatted value, so 1.0 and "1" are singular but 1.2 is not.
- Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`.

## Review Focus

- `{name:one|many}` must not break `{name}`, JSON braces in widgets, or the content check that every quoted output exists.
- A value that formats as "1.0" or "1%" is not a count; the word should follow the formatted value.
- The fixes must keep each sentence true at every slider position, not just stop the check from matching.
- The smoke flows' expected text must still match where it quotes changed sentences.

---

### Task 1: `{name:one|many}`

**Files:**
- `packages/schema/src/format.ts` (`fillOutputs`) and `format.test.ts`.
- `packages/schema/src/check.ts` (`quotedOutputs`) and `check.test.ts`.

- [ ] Write failing tests:
  - `fillOutputs("{n} {n:call|calls}", {n: 1})` gives "1 call".
  - With `n: 5` it gives "5 calls"; with `n: 1.2`, "1.2 calls".
  - An unknown name stays as written.
  - `quotedOutputs` returns the name for both forms.
- [ ] Watch them fail.
- [ ] Implement.
- [ ] Run tests.
- [ ] Commit.

### Task 2: Fix every finding

**Files:** the guard (`apps/web/ui/lesson/lesson-guard.test.ts`), plus the steps, lessons, scenes, cheatsheets and widgets of the lessons it names.

- [ ] Run the guard and watch it fail (52 groups in 33 lessons).
- [ ] Fix each one with `{name:one|many}`, a widget word choice, or a rewording where the noun isn't a count.
- [ ] Run tests until the guard passes.
- [ ] Commit.

### Task 3: Checks

- [ ] Run `timeout 590 pnpm vitest run`, lint, typecheck and `next build`.
- [ ] Run the stage audit on the changed lessons.
- [ ] Run the smoke flows that cover them.
- Expected: all clean.
