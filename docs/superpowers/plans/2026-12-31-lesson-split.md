# Each Page Loads Only Its Own Lesson: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lesson pages download only their own lesson's content. No other page downloads lesson content, either directly or through link preloading. Practice loads its bank only once the visitor is on Practice.

**Architecture:**
- A generated loader table in the content package gives one dynamic `import()` per lesson.
- A browser `LessonHost` loads the page's lesson through a cached promise inside Suspense and an error boundary, then renders the right view. The views now take the lesson as a prop.
- The small, lesson-free data the browser still needs moves to a light entry point.
- Practice's view is loaded with `next/dynamic`.

**Tech Stack:** Next.js 16 App Router (Turbopack), React 19 `use()`, TypeScript, Vitest (jsdom, Testing Library, fake-indexeddb), Python Playwright smoke tests.

**Spec:** `docs/superpowers/specs/2026-12-31-lesson-split-design.md`

## Global Constraints

- No new dependencies.
- Commits are unsigned: `git -c commit.gpgsign=false commit`.
- Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md`, `apps/web/e2e/__pycache__` or `zz-spike/`.
- Don't run prettier. Use `/usr/bin/grep`.
- Stored card fields stay byte-identical: `subject` is `SUBJECT_TITLES[home] ?? home`; `topic`, `level`, `lessonId` and `questionId` are unchanged.
- Server HTML of every lesson page still contains the lesson's content.
- Copy, exactly:
  - fallback: "Loading lesson…";
  - error heading: "This lesson didn't load";
  - error line: "Check your connection, then try again.";
  - error buttons: "Try again" and "Reload the page".
- Warming idle timeout: 1500 ms.

## Review Focus

1. **Stale files or offline.** A visitor with an old tab open after a deploy, or offline, moves to another lesson and its file 404s. Expected: the error state, where "Try again" re-imports and "Reload the page" reloads. Tested in Task 3 (rejection dropped from cache), Task 5 (buttons) and Task 10 (blocked file, then Try again).
2. **Step and task links from another page.** For example WhichPattern's "Open “…”" leads to `/dsa/dijkstra#breaks`, and a Practice card's link leads to `/sql/where#task-…`. Expected: the lesson opens at that step or task even when its file loads after navigation. Tested in Task 10 (client move from the which-pattern page to a step link).
3. **Shared lessons.** A lesson whose home differs from the subject listing it (networks and microservices lessons live in `lessons`) still records cards with its home subject's title. Tested in Task 4.
4. **Browsers without `requestIdleCallback`** (Safari). Warming still happens, through a timeout. Tested in Task 6.
5. **Moving A → B → back to A** keeps each lesson's own state; the views remount by key. Tested in Task 10 (sidebar move and back).

---

### Task 1: Light entry point

**Files:**
- Create: `content/light.ts`
- Modify: `content/package.json` (exports `"./light": "./light.ts"`)
- Test: `content/light.test.ts`

**Interfaces:**
- Produces: `@tintelix/content/light` exporting:
  - `learnCards` (re-export from `./practice/learn`);
  - `SUBJECT_TITLES: Record<string, string>`;
  - `LEETCODE`, `leetcodeUrl`, `type LeetCodeProblem` (from `./dsa/leetcode`);
  - `WHICH_PATTERN`, `WHICH_PATTERN_START`, `type Answer`, `type PatternQuestion` (from `./dsa/which-pattern`).

- [ ] **Step 1: Write the failing test** in `content/light.test.ts`:
  - `"names every subject with its title"`: `expect(SUBJECT_TITLES).toEqual(Object.fromEntries(subjects.map((s) => [s.id, s.title])))`.
  - `"re-exports the same objects as the course index"`: `learnCards`, `LEETCODE`, `leetcodeUrl`, `WHICH_PATTERN` and `WHICH_PATTERN_START` are `toBe` the index's.
  - `"imports no lesson"`: read `content/light.ts` and each relative module it imports (one level). Assert that none contains `from "./index"`, `from "../index"`, `/lesson"` or `from "@tintelix/content"`, and that the only relative imports are `./practice/learn`, `./dsa/leetcode` and `./dsa/which-pattern`.
- [ ] **Step 2: Run** `timeout 300 pnpm vitest run content/light.test.ts`. Expected: FAIL (cannot resolve `./light`).
- [ ] **Step 3: Implement `content/light.ts`** with a literal `SUBJECT_TITLES` (copy the seven titles from each `*/subject.ts`), and add the package export.
- [ ] **Step 4: Run the same command.** Expected: PASS, 3 tests.
- [ ] **Step 5: Commit** `feat(content): a light entry for what the browser still needs`.

### Task 2: The loader table

**Files:**
- Create: `content/lessons.ts` (generated; first written by Step 3's `-u` run)
- Create: `content/lessons.test.ts` (holds the generator)
- Modify: `content/package.json` (exports `"./lessons": "./lessons.ts"`)

**Interfaces:**
- Produces, from `@tintelix/content/lessons`:
  - `type DsaCode = { algos: Record<string, Algo>; listings: Record<string, { ts: string; py: string }> }`;
  - `type LoadedLesson` (the five-kind union from spec §1);
  - `hasLesson(home: string, slug: string): boolean`;
  - `loadLesson(home: string, slug: string): Promise<LoadedLesson>`, which rejects with `Error("No lesson at <home>/<slug>")` for an unknown key.
- The file imports only types (`@tintelix/schema`, `@tintelix/dsa`'s `Algo`) statically.

- [ ] **Step 1: Write `content/lessons.test.ts`.**
  - `async function tableSource(): Promise<string>`:
    - Parse the relative import specifiers of `content/index.ts` and `content/dsa/index.ts` with a regex over the source.
    - `await import()` each module.
    - For every lesson in `lessons`, `sqlLessons`, `apiLessons`, `linuxLessons` and `dsaLessons`, find the `[path, exportName]` whose export is `===` that lesson. Its kind comes from its array; its key is `` `${l.home}/${l.slug}` ``.
    - For DSA lessons, find the folder's `algo` module (the namespace `===` `dsaCode[slug].algos`) and the `listings` module (`m.listings === dsaCode[slug].listings`).
    - Emit the file: a header comment saying it is generated and to run `pnpm vitest run content/lessons.test.ts -u` after adding a lesson; the exports above; then one entry per lesson, sorted by key. Diagram, SQL, API and Linux entries are `"<key>": () => import("./<path>").then((m) => ({ kind: "<kind>", lesson: m.<name> })),`. DSA entries `Promise.all` three imports into `{ kind: "dsa", lesson, code: { algos: a as Record<string, Algo>, listings: s.listings } }`.
  - Tests:
    - `"is the generated table for the current course"`: `await expect(await tableSource()).toMatchFileSnapshot("./lessons.ts")`.
    - `"loads every written lesson as the same object, kind and code the index has"`: for every lesson of every kind, check `hasLesson(home, slug)`, then `const x = await loadLesson(home, slug)`. Expect `x.lesson` `toBe` the index object and `x.kind` to be right. For DSA, expect `x.code.algos` `toBe` `dsaCode[slug].algos` and `x.code.listings` `toBe` `dsaCode[slug].listings`. Finally, expect the count of keys to equal the count of written lessons.
    - `"knows no other path"`: `hasLesson("system-design", "nope")` is `false`, `hasLesson("dsa", "patterns")` is `false`, and `await expect(loadLesson("sql", "nope")).rejects.toThrow("No lesson at sql/nope")`.
- [ ] **Step 2: Run** `timeout 300 pnpm vitest run content/lessons.test.ts`. Expected: FAIL (file snapshot missing / `./lessons` unresolved).
- [ ] **Step 3: Write the table and add the package export.** Run `timeout 300 pnpm vitest run content/lessons.test.ts -u`, then read `content/lessons.ts` and check its first and last entries.
- [ ] **Step 4: Run without `-u`.** Expected: PASS, 3 tests. Then run `pnpm typecheck` (Expected: exit 0) and `pnpm -w run lint` (Expected: exit 0).
- [ ] **Step 5: Commit** `feat(content): one loader per lesson, generated and kept in step by a test`.

### Task 3: The cached lesson file

**Files:**
- Create: `apps/web/ui/lesson/lessonFile.ts`
- Test: `apps/web/ui/lesson/lessonFile.test.ts`

**Interfaces:**
- Consumes: `loadLesson`, `LoadedLesson` from Task 2.
- Produces:
  - `class LessonLoadError extends Error { key: string }`, with message `` `Lesson ${key} didn't load` ``;
  - `lessonFile(home: string, slug: string, load = loadLesson): Promise<LoadedLesson> & { status?: "pending" | "fulfilled" | "rejected"; value?: LoadedLesson; reason?: unknown }`;
  - `warmLesson(home: string, slug: string): void`, which swallows rejection and does nothing for `!hasLesson`;
  - `forgetLessonFiles(): void` (tests only).

- [ ] **Step 1: Write the failing tests:**
  - `"returns one promise per key"` — the same object twice, and `load` is called once.
  - `"marks the promise fulfilled with its value once loaded"` — after `await p`: `p.status === "fulfilled"` and `p.value` is the loaded object.
  - `"marks a failure as a LessonLoadError, drops it, and loads again on the next call"`:
    - a `load` that rejects once, then resolves;
    - `await expect(p).rejects.toBeInstanceOf(LessonLoadError)`, and `p.status === "rejected"`;
    - then `lessonFile(...)` is a new promise, and `load` has been called twice.
  - `"warming an unknown path loads nothing"` — `warmLesson("dsa", "patterns")` calls no loader.
- [ ] **Step 2: Run** `timeout 300 pnpm vitest run apps/web/ui/lesson/lessonFile.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** in `lessonFile.ts`. The cache is a module-level `Map<string, Promise>`. Delete the entry in the rejection handler before rethrowing the wrapped error.
- [ ] **Step 4: Run.** Expected: PASS, 4 tests.
- [ ] **Step 5: Commit** `feat(lesson): a cached, status-marked promise per lesson file`.

### Task 4: The prediction recorder takes the lesson

**Files:**
- Modify: `apps/web/ui/practice/record.ts`
- Create: `apps/web/ui/practice/backfill.ts`
- Modify: `apps/web/ui/practice/data.ts`, `apps/web/ui/sql/Walkthrough.tsx`, `apps/web/ui/api/ApiWalkthrough.tsx`, `apps/web/ui/shell/ShellWalkthrough.tsx`, `apps/web/ui/dsa/DsaLessonView.tsx`
- Test: `apps/web/ui/practice/record.test.ts`

**Interfaces:**
- Produces:
  - `recordPrediction(store: Store, lesson: { id: string; home: string; topic: string }, stepId: string, chosen: number, correct: boolean, now = new Date()): Promise<void>`, in `record.ts`, which imports only `@tintelix/content/light`, `@tintelix/practice` and types;
  - `backfillDsaPredictions(store: Store, now = new Date()): Promise<void>`, moved unchanged to `backfill.ts`, which calls `recordPrediction(store, lesson, …)`.

- [ ] **Step 1: Update the tests first.**
  - The existing calls pass the lesson: `getSqlLesson("null")!`, `getSqlLesson("where")!` and `getDsaLesson("hashing")!` from `@tintelix/content`.
  - `backfillDsaPredictions` imports from `./backfill`.
  - Add `"files a shared lesson's card under its home subject's title"`: `recordPrediction(store, { id: "net-dns", home: "networks", topic: "DNS" }, …)`, using a real networks predict step that is a learn card. If no networks lesson has one, use an SQL card with `home: "sql"` and assert the subject is `"SQL"`. Expect the stored card's `subject` to be `SUBJECT_TITLES.networks` (or `"SQL"`), and its `topic` to be the lesson's.
  - Add `"files nothing for an unknown subject id beyond its id"`: `home: "zz"` gives `subject === "zz"`.
- [ ] **Step 2: Run** `timeout 300 pnpm vitest run apps/web/ui/practice/record.test.ts`. Expected: FAIL (`./backfill` missing; type/shape mismatch).
- [ ] **Step 3: Implement** the new signature and move the backfill. Then update:
  - the four callers, to pass their `lesson`;
  - `data.ts`, to import `backfillDsaPredictions` from `./backfill`.
- [ ] **Step 4: Run** the recorder tests, plus `timeout 590 pnpm vitest run apps/web/ui/sql apps/web/ui/api apps/web/ui/shell apps/web/ui/dsa apps/web/ui/practice`. Expected: PASS.
- [ ] **Step 5: Commit** `refactor(practice): the recorder takes the lesson it was answered in`.

### Task 5: LessonHost; views take the lesson

**Files:**
- Create: `apps/web/ui/lesson/LessonHost.tsx`
- Modify: `apps/web/ui/lesson/LessonPlayer.tsx`, `apps/web/ui/sql/SqlLessonView.tsx`, `apps/web/ui/api/ApiLessonView.tsx`, `apps/web/ui/shell/ShellLessonView.tsx`, `apps/web/ui/dsa/DsaLessonView.tsx`, `apps/web/ui/dsa/PracticeList.tsx`, `apps/web/app/[subject]/[slug]/page.tsx`, `apps/web/ui/lesson/lesson.css`
- Modify (tests): every test that renders `<SqlLessonView slug=…>`, `<ApiLessonView slug=…>`, `<ShellLessonView slug=…>` or `<DsaLessonView slug=…>` (54 renders across the `ui/sql`, `ui/api`, `ui/shell` and `ui/dsa` tests)
- Test: `apps/web/ui/lesson/LessonHost.test.tsx`

**Interfaces:**
- Consumes: `lessonFile`, `LessonLoadError` (Task 3); `LoadedLesson`, `DsaCode` (Task 2).
- Produces:
  - `LessonHost({ home, slug, components, next }: { home: string; slug: string; components: Component[]; next?: { home: string; slug: string } })`;
  - the view props from spec §3: `LessonPlayer({ lesson, components })`, `SqlLessonView({ lesson, makeClient? })`, `ApiLessonView({ lesson, open? })`, `ShellLessonView({ lesson })`, `DsaLessonView({ lesson, code })`.

- [ ] **Step 1: Write `LessonHost.test.tsx`.**
  - Mock `./lessonFile` with `vi.mock`, so each test controls the promise.
  - `"renders each kind's view for a loaded lesson"`, using resolved, status-marked promises built from the real index objects:
    - `system-design/caching` → `.lesson-grid`;
    - `sql/select` → the SQL view's task list;
    - `apis/http-methods`, `linux/chmod` and `dsa/binary-search` → their views' root class.
  - `"shows Loading lesson… while the file loads"` → `getByRole("status")` has the text "Loading lesson…".
  - `"shows the error state for a load failure, and Try again loads again"`:
    - a `LessonLoadError` rejection shows the alert with heading "This lesson didn't load" and the line "Check your connection, then try again.";
    - clicking "Try again" calls `lessonFile` again and then renders the lesson;
    - "Reload the page" calls `window.location.reload` (stub it with `vi.spyOn`, or define it).
  - `"passes other errors up"`: a view that throws `new Error("boom")` inside an outer test boundary reaches that outer boundary, not the alert.
- [ ] **Step 2: Run** `timeout 300 pnpm vitest run apps/web/ui/lesson/LessonHost.test.tsx`. Expected: FAIL (module missing).
- [ ] **Step 3: Change the views to take the lesson.**
  - Remove their `@tintelix/content` imports.
  - Cheatsheet links use `lesson.home`/`lesson.slug`.
  - LessonPlayer uses the given `components`.
  - PracticeList imports from `@tintelix/content/light`.
  - Update the view tests: `slug="x"` becomes `lesson={getSqlLesson("x")!}` (and the equivalents). DSA tests pass `lesson={getDsaLesson("x")!} code={dsaCode["x"]!}`.
- [ ] **Step 4: Implement `LessonHost.tsx`** ("use client").
  - It renders a class boundary, then `<Suspense fallback={<div className="lesson-loading" role="status">Loading lesson…</div>}>`, then an inner component that calls `use(lessonFile(home, slug))` and switches on `kind`.
  - The boundary handles `LessonLoadError` only: it renders the alert. Any other error is kept in state and rethrown in render.
  - "Try again" resets the boundary state, which re-renders and calls `lessonFile` again; the rejected promise was dropped from the cache in Task 3.
  - In `lesson.css`: `.lesson-loading` gets a min-height matching the lesson grid's top (about 420px desktop, 320px at ≤ 760px), muted text, and centred content. The alert class is `.lesson-failed`.
  - Leave `next` unused for now; Task 6 uses it.
- [ ] **Step 5: Update the lesson page.**
  - Render `<LessonHost key={lesson.id} home={lesson.home} slug={slug} components={…} next={…} />` instead of the five views.
  - `components` is the diagram lesson's ids mapped to `components` from the index, filtering unknown ids out, and `[]` for other kinds.
  - `next` is the first `available` lesson after this one in `lessonSummaries(subjectId)` order, as `{ home, slug }`.
- [ ] **Step 6: Run** the LessonHost tests and `timeout 590 pnpm vitest run apps/web`. Expected: PASS. Then run `pnpm typecheck`. Expected: exit 0.
- [ ] **Step 7: Commit** `feat(lesson): each lesson page loads only its own lesson`.

### Task 6: Warming

**Files:**
- Create: `apps/web/ui/lesson/LessonWarmer.tsx`
- Modify: `apps/web/ui/lesson/LessonHost.tsx` (render `<LessonWarmer next={next} />` after the lesson loads)
- Test: `apps/web/ui/lesson/LessonWarmer.test.tsx`

**Interfaces:**
- Consumes: `warmLesson` (Task 3).
- Produces: `LessonWarmer({ next }: { next?: { home: string; slug: string } })`, which renders nothing.

- [ ] **Step 1: Write the failing tests.** Mock `./lessonFile`'s `warmLesson`.
  - `"warms the next lesson when the browser is idle"`: a stubbed `requestIdleCallback` runs its callback, and `warmLesson` is called with `("sql", "where")`.
  - `"warms through a timeout where there is no requestIdleCallback"`: delete it, use fake timers, advance 1500 ms, and expect the call.
  - `"warms a lesson link on pointer or focus, once per path"`:
    - Render the warmer plus `<a href="/sql/where">` and `<a href="/sql/where#task-x">`.
    - `pointerover` on the first and `focusin` on the second each call `warmLesson("sql", "where")`. The call count is whatever the warmer's de-duplication gives; assert 1.
    - An external `<a href="https://x.y/a/b">` and `<a href="/practice">` call nothing.
  - `"stops listening when unmounted"`.
- [ ] **Step 2: Run** `timeout 300 pnpm vitest run apps/web/ui/lesson/LessonWarmer.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Use a `useEffect` with `requestIdleCallback ?? setTimeout(…, 1500)` for `next`.
  - Add document-level `pointerover` and `focusin` listeners. Take `closest("a[href]")`; if `url.origin === location.origin` and the path has exactly two segments, call `warmLesson(seg0, seg1)`. `warmLesson` itself ignores non-lessons.
  - Keep a `Set` of warmed keys.
- [ ] **Step 4: Run.** Expected: PASS. Then run `timeout 300 pnpm vitest run apps/web/ui/lesson`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(lesson): fetch the next lesson early, and any lesson link pointed at`.

### Task 7: WhichPattern gets its ends from the server

**Files:**
- Modify: `apps/web/ui/dsa/WhichPattern.tsx`, `apps/web/app/[subject]/[slug]/page.tsx` (DsaGuidePage)
- Test: `apps/web/ui/dsa/WhichPattern.test.tsx`

**Interfaces:**
- Produces:
  - `type PatternEnd = { slug: string; topic: string; title: string; card?: PatternCard; steps: Record<string, { id: string; title: string; part?: string }> }`;
  - `WhichPattern({ ends }: { ends: Record<string, PatternEnd> })`;
  - `patternEnds(): Record<string, PatternEnd>`, exported from `WhichPattern.tsx`'s sibling `apps/web/ui/dsa/patternEnds.ts` (server-only use; it may import the index).

- [ ] **Step 1: Write the failing tests.**
  - The existing test renders `<WhichPattern ends={patternEnds()} />`.
  - Add `"has an end for every lesson step an answer can reach"`: walk `WHICH_PATTERN` answers. Each `{ lesson, step }` has `patternEnds()[lesson].steps[step]`.
  - Add `"shows the lesson an answer chain ends at"`: answer Yes, Yes, Yes (graph → costs → negative). Expect the heading `getDsaLesson("dijkstra")!.topic`, and a link to `/dsa/dijkstra#breaks` whose text contains that step's title.
- [ ] **Step 2: Run** `timeout 300 pnpm vitest run apps/web/ui/dsa/WhichPattern.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** `patternEnds()`, the prop, and the light imports in WhichPattern. DsaGuidePage passes `ends={patternEnds()}`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `refactor(dsa): the which-pattern quiz gets its lesson ends from the page`.

### Task 8: Practice loads on arrival

**Files:**
- Create: `apps/web/ui/practice/PracticeHeader.tsx`, `apps/web/ui/practice/PracticeLoader.tsx`
- Modify: `apps/web/ui/practice/PracticeView.tsx` (use `PracticeHeader`), `apps/web/app/practice/page.tsx` (render `PracticeLoader`)
- Test: `apps/web/ui/practice/PracticeLoader.test.tsx`

**Interfaces:**
- Produces:
  - `PracticeHeader()`, the `<header className="page-head">` with the h1 "Practice" and today's lead line;
  - `PracticeLoader()` ("use client"): `dynamic(() => import("./PracticeView").then((m) => m.PracticeView), { loading: () => <main className="page narrow px-page"><PracticeHeader /></main> })`.

- [ ] **Step 1: Write the failing tests.**
  - `"shows the Practice heading while the view loads, then the view"`: render `<PracticeLoader />` (fake-indexeddb as in `PracticeView.test.tsx`). The heading "Practice" shows at once, and `findByText(/No cards yet/)` appears after the load.
  - `"imports no course content itself"`: `PracticeLoader.tsx`'s source has no `@tintelix/content` and no static `./PracticeView` import (only the `import("./PracticeView")` call).
- [ ] **Step 2: Run** `timeout 300 pnpm vitest run apps/web/ui/practice/PracticeLoader.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** the two components, and use them in PracticeView and the page.
- [ ] **Step 4: Run** it and `timeout 300 pnpm vitest run apps/web/ui/practice`. Expected: PASS.
- [ ] **Step 5: Commit** `perf(practice): the bank loads only once you're on Practice`.

### Task 9: Guard against browser code reaching the whole course

**Files:**
- Test: `apps/web/app/bundle-guard.test.ts`

- [ ] **Step 1: Write the test.**
  - `"no browser-side file reaches the whole course"`:
    - Walk every `.ts`/`.tsx` under `apps/web/ui` and `apps/web/app` (not tests) that starts with `"use client"`.
    - Follow its relative static imports transitively. Skip `import type`/`export type` and `import("…")` calls.
    - Collect the files that import `"@tintelix/content"` (the root, exactly).
    - Expect `[]`. The failure message lists each file with its import chain.
  - Also assert the walker sees at least 40 browser files, so a broken parser can't pass vacuously.
- [ ] **Step 2: Show it can fail.**
  - Temporarily add `import { lessons } from "@tintelix/content"; void lessons;` to `apps/web/ui/lesson/LessonWarmer.tsx`.
  - Run `timeout 300 pnpm vitest run apps/web/app/bundle-guard.test.ts`. Expected: FAIL, naming LessonWarmer.
  - Revert.
- [ ] **Step 3: Run again.** Expected: PASS.
- [ ] **Step 4: Commit** `test: no browser-side file reaches the whole course`.

### Task 10: Smoke flow, full checks and weights

**Files:**
- Modify: `apps/web/e2e/lesson_smoke.py` (add `lesson_split_flow` and put it in the flow list after `seo_flow`)

- [ ] **Step 1: Write `lesson_split_flow(page)`.**
  - **Lesson pages ship only their own content.** For each path, fetch its HTML, then each `/_next/static/…js` it references. Assert none contains the listed other-lesson markers:
    - `/system-design/caching`, against a latency-percentiles step title ("What the tail taught us");
    - `/sql/select`, against a `sql/where` task title;
    - `/dsa/binary-search`, against a `dsa/heaps` step title.
    Read the titles from the content files when writing the flow.
  - **Other pages download no lesson content, even through preloading.** On `/`, `/system-design`, `/cheatsheets` and `/components`:
    - collect every `.js` response with `page.on("response")`, then wait 3000 ms;
    - assert no body contains any of five markers: one step or task title each from system-design, sql, apis, linux and dsa.
  - **The lesson is in the HTML.** `/system-design/caching`'s HTML contains its first step's title.
  - **Moving with the sidebar, and back.**
    - On `/sql/select`, wait for the view.
    - Hover the sidebar link to the next lesson, wait 500 ms, then add a MutationObserver flag for `.lesson-loading`.
    - Click the link. Expect its h1, and the flag false.
    - Go back. Expect the select lesson's h1 and its task list.
  - **Step link from another page.**
    - From `/dsa/which-pattern`, answer Yes, Yes, Yes and click the "Open “…”" link.
    - Expect the URL `#breaks`, and the DSA view's current step heading to be that step's title.
  - **Error state.**
    - Make a new context. Route-abort requests to JS chunks containing `dsa/heaps`-only text: fetch and inspect bodies via `route.fetch()`, and abort when the body contains the heaps marker.
    - From `/dsa/binary-search`, click the sidebar link to heaps.
    - Expect the alert "This lesson didn't load".
    - Unroute, click "Try again", and expect the heaps h1 under the lesson view. If the bundler caches the failed chunk, so that Try again can't recover, record a ruling and assert "Reload the page" recovers instead.
- [ ] **Step 2: Build and start.**
  - Run `(cd apps/web && timeout 590 pnpm build)`. Expected: exit 0.
  - Start the production server: `(cd apps/web && (npx next start -p 3123 > /tmp/start.log 2>&1 &)); sleep 8`.
- [ ] **Step 3: Run the new flow.** Run `cp apps/web/e2e/lesson_smoke.py /tmp/smk/ && timeout 300 python3 /tmp/smk/run.py http://localhost:3123 lesson_split_flow light_pages_skip_engine`. Expected: both pass.
- [ ] **Step 4: Run the full smoke suite.** Expected: every flow passes.
- [ ] **Step 5: Weigh the pages.** Run `python3 /tmp/audit/weight.py > /tmp/weight-after.txt`, then compare with `/tmp/weight-before.txt`. Expected: lesson pages and Home are about 600 KB or more lighter in JS, and Practice is about the same.
- [ ] **Step 6: Run all checks.** Run `timeout 590 pnpm vitest run`, `pnpm -w run lint` and `pnpm typecheck`. Expected: all green.
- [ ] **Step 7: Commit** `test(e2e): lesson pages load only their own lesson`.

## Final checks (after Task 10)

- `git status` shows none of the never-commit files staged. `zz-spike/` is excluded by `.git/info/exclude`.
- Restart the dev server after the build if it was running: `(pnpm --filter @tintelix/web dev --port 3123 > /tmp/dev.log 2>&1 &); sleep 30`.
