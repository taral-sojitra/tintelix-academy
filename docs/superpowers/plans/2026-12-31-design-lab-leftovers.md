# Design Lab Leftovers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the 15 deferred Design Lab minors from PRs #192 and #193.

**Architecture:** Small changes in the share reader, `normalise`, the model's classes and jobs, the dots, the goals' percent, and the two views' loading and leaving. Each change is covered by a test that fails first.

**Tech Stack:** As before.

**Spec:** `docs/superpowers/specs/2026-12-31-design-lab-leftovers-design.md`

## Global Constraints

- Challenge numbers are unchanged. The existing model, goals and challenge tests pass, except PR 1's test that an edit made before load wins, which this plan replaces.
- Commits are unsigned. Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`. Don't run prettier.

## Review Focus

1. **Blocking edits before load must not block them after load,** including when the store is unavailable (private browsing). Test in Task 3.
2. **Dropping the stash on a back-forward restore must not drop a save that's still waiting to be written.** The page is alive and still holds it. Test in Task 3.
3. **The call dots never add load:** with the breaker off, busy, served and p99 are exactly as before. Test in Task 2.
4. **Accepting a missing final `~`** must not make a truncated link with parts but no traffic readable. Test in Task 1.
5. **A link to the same design with moved boxes asks;** an identical link still opens straight away. Test in Task 1.

---

### Task 1: Links and saves

**Files:**
- Modify: `apps/web/ui/lab/share.ts`, `share.test.ts`, `design.ts`, `design.test.ts`, `FreeView.tsx`, `FreeView.test.tsx`, `content/lab/lab.content.test.ts` (the split `else`/`if` only)

- [ ] **Step 1: Write the failing tests:**
  - `opens links a chat app has changed`: `%7E`, a trailing `.` or `)`, and a missing final `~` with no links. A link cut off before its parts is still null.
  - `clamps shard counts in a link`: `s0` → 1, `s9` → 8.
  - `puts a missing partner back linked from the app servers` (design.test, normalise with `partner: true`).
  - FreeView:
    - `asks when only the boxes have moved`;
    - `doesn't ask when the extras were switched on in another order`;
    - `treats a #v1%7E… address as a share link`.
- [ ] **Step 2: Run them and watch them fail.** Run: `timeout 300 pnpm vitest run apps/web/ui/lab/share.test.ts apps/web/ui/lab/design.test.ts apps/web/ui/lab/FreeView.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement:**
  - `decodeShare`: try `decodeURIComponent`, strip trailing `[.,;:!?)\]]+`, make the third `~` optional, and clamp shards.
  - `normalise`: when it adds the partner, also add the app → partner link.
  - `FreeView`: `sameState` uses `sameLayout` and `clampTraffic` JSON; `SHARE_CODE` is `/^#?v\d+(~|%7E)/i`.
- [ ] **Step 4: Run them and watch them pass.** Expected: PASS.
- [ ] **Step 5: Commit** `fix(lab): sturdier share links and the partner's link`.

### Task 2: What the Lab shows

**Files:**
- Modify: `content/lab/model.ts`, `model.test.ts`, `content/lab/goals.ts`, `goals.test.ts`, `apps/web/ui/lab/dots.ts`, `dots.test.ts`, `lab.css`

**Interfaces:**
- Produces:
  - `ClassKind` adds `"call"`;
  - Dot kinds add `"backlog"`;
  - `jobs` is null when writes are 0.

- [ ] **Step 1: Write the failing tests:**
  - `draws checkouts to the database and the partner calls as their own class, adding no load` (Review Focus 3: busy, served and p99 are unchanged);
  - `has no jobs when there are no writes`;
  - `writes goal details with a thousands comma` (goals, a workers busy of 12.5);
  - `draws emails the workers can't keep up with as a backlog at the queue` (dots).
- [ ] **Step 2: Run them and watch them fail.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them and watch them pass,** and all of `content/lab` and `apps/web/ui/lab`. Expected: PASS.
- [ ] **Step 5: Commit** `fix(lab): partner calls, a queue backlog and no emails without writes`.

### Task 3: Loading and leaving

**Files:**
- Modify: `apps/web/ui/lab/ChallengeView.tsx`, `ChallengeView.test.tsx`, `FreeView.tsx`, `FreeView.test.tsx`, `saved.ts`, `free.ts`, `dots.ts`

- [ ] **Step 1: Write the failing tests:**
  - ChallengeView and FreeView:
    - `ignores edits until the save has loaded`, which replaces PR 1's merge test. Edits work once loaded, even when the store is unavailable (Review Focus 1).
    - `drops the leftover copy when the page comes back from the back-forward cache, but keeps a save still waiting` (Review Focus 2).
  - FreeView: `saves once when a dragged box is let go`.
  - FreeView: `stops the Link copied timer when the page is left`.
- [ ] **Step 2: Run them and watch them fail.** Expected: FAIL. The drag test may pass already; if it does, it is a pinning test.
- [ ] **Step 3: Implement.** The editing area gets `inert={!ready}`, and `update`/`change` return early until ready. A `pageshow` listener drops the stash when `persisted` is true and then re-stashes anything still pending. The timer goes in a ref and is cleared on unmount. Remove the stale JSDoc on `useDots`.
- [ ] **Step 4: Run them and watch them pass,** and all of `apps/web/ui/lab`. Expected: PASS.
- [ ] **Step 5: Commit** `fix(lab): no edits before the save loads, no stale copy after Back`.

## Final checks

- Run `timeout 590 pnpm vitest run`, `pnpm -w run lint` and `pnpm typecheck`: all pass.
- Run `(cd apps/web && timeout 590 pnpm build)` and `light.py`: clean.
- Smoke on the production build: `lab_flow lab_phone lab_more_flow lab_final_flow lab_free_flow`.
