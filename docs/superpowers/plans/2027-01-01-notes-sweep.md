# Notes sweep Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the review notes learners would still notice, and record what happened to all 147 in-scope notes.

**Architecture:** Small fixes in place: the search index builder, the matcher, the search window and shortcut,
one Practice prompt, the Lab's design repair, three lesson sentences. One commit per area.

**Tech Stack:** TypeScript, React 19, Next.js 16, Vitest (jsdom), Python Playwright smoke.

**Spec:** docs/superpowers/specs/2027-01-01-notes-sweep-design.md

## Global Constraints

- No new dependencies. Unsigned commits. Don't run prettier.
- Copy in plain words; no new UI strings beyond those named here.
- Every behaviour fix gets a test that fails first.

## Review Focus

- A cheatsheet line with both a model number and a literal brace (`{id}`) — the number fills, the brace stays.
- Ctrl+click on a result while another result is active — the window stays, nothing navigates here.
- An IME Enter with `keyCode` 229 but no `isComposing` (older Safari) — still ignored.
- The scrollbar padding is put back exactly as it was when the window closes (no leftover padding).
- "/" on `<input type="search">` or `type="email"` — still a character, not a shortcut.

---

### Task 1: Search index (N173, N174)

**Files:** Modify `content/search.ts`; Test `content/search.test.ts`

- [ ] Write failing tests:
  - `keeps literal braces a task lesson's cheatsheet shows` — some SQL/API doc line contains `{` (find one in source whose text has `{id}` or similar) and no line contains `…` from a placeholder unless the source had `…`.
  - `fills DSA cheatsheet numbers as the cheatsheet page does` — for every DSA lesson, the doc's sheet lines equal `fillOutputs(text, cheatsheetCounts(lesson, dsaCode[slug].algos))` made plain; no `{name}` whose name is in the counts remains.
  - `indexes the DSA pattern card, time and space, and questions` — binary-search doc has headings "When to reach for it", "Time and space", "Questions to ask"; a line starts `Signal: `.
  - `indexes a task lesson's syntax and Watch out` — a SQL doc has headings "Syntax" and "Watch out"; the Syntax line is the code, whitespace collapsed.
  - Replace the old "leaves no placeholder" test: for stage and DSA lessons, no placeholder whose name is an output remains.
- [ ] Implement in `searchDocs()`: `plain(text, outputs?)` stops replacing leftovers with "…"; DSA outputs from `cheatsheetCounts`; task lessons get `{heading: "Syntax", lines: [code]}` first and `{heading: "Watch out", lines: [mistake]}` last; DSA lessons get the card, runs and ask sections first, in the page's order.
- [ ] Run `pnpm vitest run content/search.test.ts`, commit.

### Task 2: Matcher (N175, N176)

**Files:** Modify `apps/web/ui/search/match.ts`; Test `apps/web/ui/search/match.test.ts`

- [ ] Failing tests: `shows a long summary whole` (a 200-character summary, matched by a summary word, comes back uncut with its marks); `reads decomposed accents as one word` (`"Re\u0301sume\u0301"` finds the Café doc).
- [ ] `wordsOf` uses `/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu`; `run` cuts only when the shown field isn't the summary.
- [ ] Run the file, commit.

### Task 3: Search window (N170, N177, N178, N179, N180)

**Files:** Modify `apps/web/ui/search/SearchDialog.tsx`, `search.css`; Test `SearchDialog.test.tsx`

- [ ] Failing tests:
  - `leaves the window open when a result is opened in a new tab` — Ctrl, Meta and Shift clicks and a middle (auxclick) click don't call onClose.
  - `puts focus back on the Search button when a result is the page you're on` — usePathname "/system-design/caching"; Enter on Caching calls onClose("dismiss") and doesn't push.
  - `doesn't open a result on Enter while composing` — keyDown Enter with `isComposing: true`, and with `keyCode: 229`.
  - `cuts a long query in what's announced` — a 300-letter query announces at most 60 letters plus "…".
  - `pads the page by the scrollbar's width while open, and puts it back` — with innerWidth 1000 and clientWidth 985, body gets padding-right 15px, and its earlier value back on close.
  - Links have `prefetch={false}` — assert via the `next/link` mock receiving `prefetch: false` (mock Link).
- [ ] Implement: `onClick(e)` returns early (no onClose) for modifier or non-primary clicks; `onAuxClick` does nothing; same-page check with `usePathname()` and `location.hash`; IME guard; `prefetch={false}`; announced query `cutQuery(q, 60)`; `.search-note { overflow-wrap: anywhere; }`; padding-right compensation in the open effect.
- [ ] Run the file, commit.

### Task 4: Shortcut (N171, N172)

**Files:** Modify `apps/web/ui/search/SearchButton.tsx`; Test `SearchDialog.test.tsx`

- [ ] Failing tests: `opens with / from a slider, checkbox or radio button`; `ignores a keydown with no key` (dispatch a KeyboardEvent with no key; no throw, no window); `leaves Ctrl+K to a text field on a Mac` (navigator.platform "MacIntel": Ctrl+K in an input doesn't open, ⌘K does, Ctrl+K on the body does).
- [ ] `typingIn` treats only text-like inputs (not range, checkbox, radio, button, submit, reset, color, file, image) as typing; `typeof e.key !== "string"` returns; Mac check `/Mac|iPhone|iPad/.test(navigator.platform)`.
- [ ] Run the file, commit.

### Task 5: spot-11, Lab repair, wording at 1 (N112, N162, N056)

**Files:** `content/practice/dsa/patterns.ts`, `apps/web/ui/lab/design.ts`, `content/system-design/queueing/lesson.ts`, `content/system-design/scaling/steps.ts`, `content/networks/subnetting/steps.ts`; tests beside each.

- [ ] Failing tests:
  - practice content: `every spot prompt asks for something` — each spot prompt contains an imperative verb from the list (find, count, check, decide, list, give, print, answer, turn, pick, report, show) or ends with "?"; spot-11 fails today.
  - `apps/web/ui/lab/design.test.ts`: `keeps a restored partner's link when the save already had it`.
  - content: at workers 1 the queueing readout says "it is", not "each is"; at nodes 1 scaling step says no "only 1×"; at one subnet, subnetting says "in it", not "each".
- [ ] Fix each; run tests; commit.

### Task 6: Record

**Files:** Create `docs/superpowers/notes-sweep-2027-01.md`

- [ ] Every N035–N181 with its status and why; the Linux footer finding added to item 6's list. Commit.

## Closing checks

- `timeout 590 pnpm vitest run` → all pass. `pnpm -w run lint`, `pnpm typecheck` → clean.
- `(cd apps/web && timeout 590 pnpm build)` → succeeds.
- Smoke subset on the production build: search, lab and practice flows → pass.
