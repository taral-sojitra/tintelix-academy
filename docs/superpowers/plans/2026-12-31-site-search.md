# Site Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A search window, opened from the top bar on every page, over lessons, cheatsheets, challenges, components, guides and pages.

**Architecture:**
- `searchDocs()` in the content package builds the docs, and a static route serves them as JSON.
- A pure matcher in the web app prepares the docs and ranks hits.
- The top bar's button loads the window and the index the first time it opens.

**Tech Stack:** As before (Next.js 16, React 19, Vitest).

**Spec:** `docs/superpowers/specs/2026-12-31-site-search-design.md`

## Global Constraints

- No new dependencies. Copy is word for word where the spec gives it.
- Nothing is added to a page's first load except the button and its shortcut listener. The index and window load on the first open.
- 390 px wide and keyboard use.
- Commits are unsigned. Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`. Don't run prettier.

## Review Focus

1. **The shortcut inside text fields:** `/` typed in an input, textarea, contenteditable, SQL editor or terminal must not open search. Ctrl+K must not open it inside an editor that uses Ctrl+K itself; editors here are textareas or contenteditable. Test in Task 3.
2. **Queries the matcher could choke on:** an empty query, only spaces or punctuation, regex characters (`(`, `*`, `\`), very long input, and non-ASCII text. These give no hits or sensible hits, never a crash. Test in Task 2.
3. **Every href in the index leads somewhere:** each lesson, cheatsheet, challenge, component card, guide and page href matches a real route or anchor. Test in Task 1.
4. **Focus:** Esc and opening a result put focus somewhere sensible, the window traps Tab, and a second open reuses the loaded index without fetching again. Test in Task 3.
5. **The index failing to load:** a clear message and Try again, not an endless "Loading…". Test in Task 3.

---

### Task 1: The index

**Files:**
- Create: `content/search.ts`, `content/search.test.ts`, `apps/web/app/search-index.json/route.ts`
- Modify: `content/index.ts` (exports `searchDocs` and `SearchDoc`)

**Interfaces:**
- Produces:
  ```ts
  export interface SearchDoc {
    id: string;
    kind: "lesson" | "challenge" | "component" | "guide" | "page" | "subject";
    name: string;
    subtitle?: string;
    where: string;
    href: string;
    summary: string;
    sheetHref?: string;
    sheet?: { heading: string; lines: string[] }[];
  }
  ```
  and `searchDocs(): SearchDoc[]`.

- [ ] **Step 1: Write the failing tests:**
  - `lists every available lesson once, under its home subject, with its cheatsheet`;
  - `fills cheatsheet numbers and leaves no placeholder, ** or backtick`;
  - `lists the eight challenges and free build, every component card, the DSA guides, the subjects and the main pages`;
  - `gives every result an href that leads somewhere` (Review Focus 3): lesson and cheatsheet hrefs from the lesson lists, `/lab/<id>`, `/components#<id>` for real card ids, `/dsa/<guide>`, `/<subject>`, and the four main pages;
  - `keeps ids unique`.
- [ ] **Step 2: Run them and watch them fail.** Run: `timeout 300 pnpm vitest run content/search.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Stage lessons fill their numbers with `lesson.model.run({ ...defaults, ...cheatsheetInputs })` and `fillOutputs`. The route is `export const dynamic = "force-static"` with `GET` returning `Response.json(searchDocs())`.
- [ ] **Step 4: Run them and watch them pass.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(search): the index`.

### Task 2: The matcher

**Files:**
- Create: `apps/web/ui/search/match.ts`, `apps/web/ui/search/match.test.ts`

**Interfaces:**
- Produces:
  - `prepareIndex(docs: SearchDoc[]): Prepared`;
  - `search(index: Prepared, query: string, limit?: number): Hit[]`;
  - `interface Hit { doc: SearchDoc; href: string; label: string; snippet: { text: string; marks: [number, number][] } }`;
  - `EXAMPLES = ["p99", "LEFT JOIN", "Kafka", "binary search", "chmod"]`.

- [ ] **Step 1: Write the failing tests** (on a small hand-made index, plus a few on the real one):
  - `needs every word to start a word in the result`;
  - `ranks a name match above a summary match above a cheatsheet match`;
  - `opens the cheatsheet when only the cheatsheet matches, labelled Cheatsheet`;
  - `expands short forms` (k8s, lb, db, dns, jwt);
  - `allows one typo when nothing matches exactly, in words of five letters or more`;
  - `ignores case and diacritics`;
  - `marks the matched words in the snippet and cuts long lines around the first match`;
  - `never chokes on empty, punctuation-only, regex-like, very long or non-ASCII queries` (Review Focus 2);
  - `finds the right lesson first on the real index for p99, LEFT JOIN, Kafka, binary search and chmod`.
- [ ] **Step 2: Run them and watch them fail.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them and watch them pass.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(search): the matcher`.

### Task 3: The window and the button

**Files:**
- Create: `apps/web/ui/search/SearchButton.tsx`, `apps/web/ui/search/SearchDialog.tsx`, `apps/web/ui/search/search.css`, `apps/web/ui/search/SearchDialog.test.tsx`
- Modify: `apps/web/ui/TopBar.tsx`, `apps/web/ui/TopBar.test.tsx`, `packages/stage/src/icons.ts` (a `search` icon)

**Interfaces:**
- Consumes: Task 2.
- Produces:
  - `SearchButton()`;
  - `SearchDialog({ onClose, loadIndex, navigate })`. `loadIndex` and `navigate` are for tests, and default to fetch and the router.

- [ ] **Step 1: Write the failing tests:**
  - `opens from the top bar's Search button, and with / and Ctrl+K`;
  - `doesn't open on / in a text field, a textarea or an editable area` (Review Focus 1);
  - `shows examples when empty, and fills the box with one when chosen`;
  - `lists results as you type, moves with the arrows and opens one with Enter` (navigate called with the href, window closed);
  - `announces how many results, and says when there are none`;
  - `closes on Esc and puts focus back on the Search button`;
  - `keeps Tab inside the window` (Review Focus 4);
  - `loads the index once, however often it opens` (Review Focus 4);
  - `says when the index can't load, and tries again` (Review Focus 5).
- [ ] **Step 2: Run them and watch them fail.** Expected: FAIL.
- [ ] **Step 3: Implement.** The button lazy-loads the window with `React.lazy`. The index is a module-level promise, cleared if the fetch fails.
- [ ] **Step 4: Run them and watch them pass,** and all of `apps/web/ui`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(search): the window and the button`.

### Task 4: Smoke flow

**Files:**
- Modify: `apps/web/e2e/lesson_smoke.py`

- [ ] **Step 1: Add `search_flow`:**
  1. Ctrl+K on Home, type "p99", Enter, and land on the latency lesson.
  2. `/` in a lesson opens search; Esc closes it.
  3. Inside the SQL editor `/` types a slash and doesn't open search.
  4. Search "chmod" and land on the chmod lesson.
- [ ] **Step 2: Add `search_phone`** at 390 px: the window fills the screen and the page doesn't scroll sideways.
- [ ] **Step 3: Run** them on a dev server. Expected: ok.
- [ ] **Step 4: Commit** `test(e2e): site search`.

## Final checks

- Run `timeout 590 pnpm vitest run`, `pnpm -w run lint` and `pnpm typecheck`: all pass.
- Run `(cd apps/web && timeout 590 pnpm build)` (`/search-index.json` must be static) and `light.py` (the light pages still load no engine): clean.
- Smoke on the production build: `search_flow search_phone lab_flow practice_flow home_start_here lesson_flow`.
- Screenshots of the window on desktop and phone, in both themes.
