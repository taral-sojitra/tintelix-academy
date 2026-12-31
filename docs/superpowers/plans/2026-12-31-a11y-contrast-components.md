# Readable for Everyone Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pass WCAG 2.1 AA (axe-core) on the audit's 31 pages in both themes, and make the Components page fit every screen.

**Architecture:** Contrast is fixed in the theme tokens (`packages/theme`), guarded by a contrast test over every text/background pair and a CSS scan for white text on light fills. Names, focusable scrollers, roles and link underlines are small component and CSS changes. A new smoke flow pins the Components fit.

**Tech Stack:** As before (Next.js 16, React 19, Vitest, Python Playwright smoke).

**Spec:** `docs/superpowers/specs/2026-12-31-a11y-contrast-components-design.md`

## Global Constraints

- No new dependencies. axe-core runs only from a scratch install during verification.
- Every text colour ≥ 4.5:1 on every light background it sits on, both themes; aim ≥ 4.6:1 for headroom.
- Accents, bars, lines and icons keep `--primary`; only fills that carry white text use `--primary-fill`.
- Blueprint's dark diagram stage must still pass.
- Commits are unsigned. Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`. Don't run prettier.

## Review Focus

1. **Blueprint's dark stage:** labels and node text on `--stage`, `--stage-2` and `--node-bg` still ≥ 4.5:1 after the token changes. Test in Task 1.
2. **White text on any light fill:** status badges and numbered dots on `--green`, `--amber`, `--red` or `--primary` with `#fff` text. Test in Task 1 (CSS scan).
3. **Hover and current states:** `.btn.primary:hover` and current-step fills keep ≥ 4.5:1 with white. Test in Task 1 (pairs).
4. **Screen-reader users lose nothing:** a step button named by its short label still exposes the full title (as its description). Test in Task 3.
5. **Lab focus after removing a part:** focus still lands on that part's palette button once names change. Test in Task 3.

---

### Task 1: Theme colours that pass, with a test

**Files:**
- Modify: `packages/theme/src/tokens.ts`, `packages/theme/src/theme.css`, `packages/theme/src/tokens.test.ts`
- Modify: CSS rules that put `#fff` text on `var(--primary)` or `var(--green)`: `apps/web/app/globals.css` (`.btn.primary`, `.hero-how li::before`), `apps/web/ui/lesson/lesson.css` (`.ctrl.primary`), `apps/web/ui/sql/sql.css` (`.sql-clauses button.cur`, `.req-no`, `.pin`, `.sql-tasks li.done .tk-no`), `apps/web/ui/shell/shell.css` (`.fv-tag.t-here`)
- Test: `packages/theme/src/tokens.test.ts`, `apps/web/app/contrast.test.ts` (new)

**Interfaces:**
- Produces: CSS variable `--primary-fill` in both themes.

- [ ] **Step 1: Write the failing tests**
  - In `tokens.test.ts`, `it("every text colour reaches 4.5:1 on the backgrounds it sits on")`, with a `contrast(a, b)` helper (WCAG relative luminance). For each theme assert ≥ 4.5 for:
    - `--ink`, `--ink-2`, `--muted`, `--faint`, `--primary-ink`, `--green-ink`, `--amber-ink`, `--red-ink` on each of `--bg`, `--surface`, `--surface-2`, `--primary-soft`;
    - each status ink on its own soft (`--green-ink`/`--green-soft`, `--amber-ink`/`--amber-soft`, `--red-ink`/`--red-soft`);
    - `#ffffff` on `--primary-fill`, `--primary-ink`, `--green-ink`, `--amber-ink`, `--red-ink`;
    - `--label`, `--node-sub`, `--node-ink` on `--node-bg`, and `--label` on `--stage` and `--stage-2`.
  - On failure, the message names the theme, the pair and the ratio.
  - New `apps/web/app/contrast.test.ts`, `it("no rule puts white text on a light fill")`: scan every `.css` under `apps/web/app`, `apps/web/ui` and `packages/stage/src`. Fail on any rule block containing `color: #fff` (or `white`) together with `background: var(--primary)`, `var(--green)`, `var(--amber)` or `var(--red)`.
- [ ] **Step 2: Run them.** `timeout 200 pnpm vitest run packages/theme apps/web/app/contrast.test.ts`. Expected: FAIL, naming Warm `--faint` on `--surface` (2.83), `#fff` on `--primary-fill` (missing), and the CSS rules listed above.
- [ ] **Step 3: Change the tokens and the rules**
  - Add `--primary-fill`: Warm about `#c94d1e`, Blueprint `#2563ff`.
  - Change `--faint` (Warm about `#786750`, Blueprint about `#606b7f`).
  - Warm `--muted`, `--label`, `--node-sub`; the status inks that fail: Warm `--amber-ink` and `--green-ink`, Blueprint `--green-ink` and `--amber-ink`.
  - For each value, take the lightest shade of today's hue (same hue and saturation, lower lightness) that reaches ≥ 4.6:1 on its darkest required background. Mirror every change in `theme.css`.
  - Switch the listed rules to `var(--primary-fill)` (or `var(--green-ink)` for `.tk-no`). Background and border change together.
- [ ] **Step 4: Run them.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.** `fix(theme): text colours that pass WCAG AA in both themes`

### Task 2: Components page fits

**Files:**
- Modify: `apps/web/app/globals.css` (`.comp-grid`, `.comp-nums`)
- Modify: `apps/web/e2e/lesson_smoke.py` (new flow `components_fit`, added to the flow list after `site_search_phone`)

- [ ] **Step 1: Write the smoke flow `components_fit`.**
  - At 390×844 and at 1440×900, open `/components` and assert `document.documentElement.scrollWidth` equals the viewport width.
  - Assert every `article.comp`'s right edge is ≤ the viewport width.
  - At 390 px, assert the circuit breaker card's "Opens when" `dd` is fully inside its card.
  - Return a one-line summary with both widths.
- [ ] **Step 2: Run it on a dev server.** `timeout 300 python3 /tmp/smk/run.py http://localhost:3123 components_fit`. Expected: FAIL (`scrollWidth` 911 at 390).
- [ ] **Step 3: Fix the CSS.**
  - `.comp-grid` columns use `minmax(min(340px, 100%), 1fr)`, and the phone rule uses `minmax(0, 1fr)`.
  - `.comp-nums div` wraps (`flex-wrap: wrap`).
  - `.comp-nums dd` may wrap (`white-space: normal; overflow-wrap: anywhere; text-align: right`); a long value drops under its label.
- [ ] **Step 4: Run it.** Expected: ok.
- [ ] **Step 5: Commit.** `fix(components): cards fit the screen; long numbers wrap`

### Task 3: Names that match what's shown

**Files:**
- Modify: `apps/web/ui/lesson/StepTrack.tsx`, `apps/web/ui/dsa/DsaNarrative.tsx`
- Modify: `apps/web/ui/lab/Palette.tsx`, `apps/web/ui/lab/ChallengeView.tsx`, `apps/web/ui/lab/FreeView.tsx` (focus selectors)
- Test: `apps/web/ui/lesson/StepTrack.test.tsx` (new or existing), `apps/web/ui/dsa/DsaNarrative.test.tsx` (if present; otherwise the DSA lesson view test), `apps/web/ui/lab/LabCanvas.test.tsx`, plus existing tests that read palette `aria-label`

- [ ] **Step 1: Write the failing tests**
  - `it("names each step by what it shows, with the full title as its description")`: render a track whose step has `title: "Add a cache"` and `short: "Fix"`. Expect a button named `"Step 2: Fix"` whose `title` attribute is `"Add a cache"`. Do the same for the DSA narrative steps.
  - `it("names each part button by what it shows")`: each palette button's accessible name starts with its part name (for example `/^Load balancer/`) and contains its note's text. The button carries `data-kind`, and no `aria-label` differs from its text.
  - Keep (or add) `it("puts focus on the part's palette button after the part is removed")` using the new selector.
- [ ] **Step 2: Run them.** `timeout 300 pnpm vitest run apps/web/ui/lesson apps/web/ui/dsa apps/web/ui/lab`. Expected: FAIL on the names.
- [ ] **Step 3: Implement**
  - Step buttons: `aria-label={\`Step ${i + 1}: ${s.short}\`}` and `title={s.title}`.
  - Palette buttons: drop `aria-label` and `aria-describedby`; the name comes from the visible text (name and note); add `data-kind={kind}`.
  - Focus selectors become `.lab-palette button[data-kind="${kind}"]`.
- [ ] **Step 4: Run them.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.** `fix(a11y): step and part buttons are named by what they show`

### Task 4: Code boxes, the lesson figure, underlined text links

**Files:**
- Modify: `apps/web/ui/dsa/CodePanel.tsx` (the scrolling body), `apps/web/ui/lesson/LessonPlayer.tsx` (`.stage-host`)
- Modify: cheatsheet CSS for `pre` in syntax/code cards (`apps/web/app/globals.css` or the sheet styles); link underline rules for `.sheet-card a`, `.sheet-foot a`, the Components cards' lesson links, and lesson step text links
- Test: `apps/web/ui/dsa/CodePanel.test.tsx` (existing), `apps/web/ui/lesson/LessonPlayer.test.tsx` (existing)

- [ ] **Step 1: Write the failing tests**
  - `it("can be reached and scrolled with the keyboard")`: the code scroller has `tabIndex` 0 and `role="region"`, named `"Code"`.
  - `it("shows the diagram as a labelled figure")`: `getByRole("figure", { name: /^Animated diagram:/ })` exists and no `role="img"` host remains.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement**
  - The scroller gets `tabIndex={0} role="region" aria-label="Code"`.
  - The stage host gets `role="figure"`.
  - In CSS:
    - cheatsheet `pre` gets `white-space: pre-wrap; overflow-wrap: anywhere; overflow-x: visible`;
    - in-text links get `text-decoration: underline; text-underline-offset: 2px`;
    - card-style links (`.sheet-link`, `.guide-link`, `.btn`) stay as they are.
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.** `fix(a11y): reachable code, a labelled diagram, underlined links in text`

### Task 5: Search results are link-options

**Files:**
- Modify: `apps/web/ui/search/SearchDialog.tsx`, `apps/web/ui/search/search.css`, `apps/web/ui/search/SearchDialog.test.tsx`, `apps/web/e2e/lesson_smoke.py` (`site_search_flow`)

- [ ] **Step 1: Write the failing test.** `it("makes each result one link that is itself the option")`: each `option` is an `A` element with an `href`. No option contains another link or button. The active option has `aria-selected="true"` and the box's `aria-activedescendant` is its id. Each list item has `role="none"`.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `<li role="none">` wraps `<Link role="option" id aria-selected tabIndex={-1} className={on} onMouseMove onClick>`.
  - CSS moves the active highlight from `li.on a` to `a.on`.
  - Update the existing tests that read `option.querySelector("a")`.
  - In `site_search_flow`, click the option itself.
- [ ] **Step 4: Run it.** `timeout 300 pnpm vitest run apps/web/ui/search`. Expected: PASS.
- [ ] **Step 5: Commit.** `fix(search): each result is a single link option`

## Final checks

- `timeout 590 pnpm vitest run`, `pnpm -w run lint` and `pnpm typecheck` all pass.
- `(cd apps/web && timeout 590 pnpm build)` and `light.py` are clean.
- The axe re-run (`/tmp/audit/axe.py` against the production build) shows zero violations on all 31 pages × 3 views and the search window. Any rule still failing is fixed in the same spirit and ledgered.
- The phone and desktop crawls (`/tmp/audit/crawl.py`) find no page wider than the screen.
- Smoke on production passes: `components_fit site_search_flow site_search_phone lab_flow lab_free_flow lesson_flow dsa_arrays_flow sql_flow practice_flow home_start_here sql_cheatsheet`.
- Screenshots of Home, a lesson, a cheatsheet, Components and the Lab, on desktop and phone, in both themes.
