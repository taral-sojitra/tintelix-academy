# Each page loads only its own lesson (audit item 3: speed)

Approved by Taral on 31 Dec 2026 ("Next" after the design message).

## Why

The site is SSG, so the first paint is fast (about 0.5–0.7 s). The slow part is script. All 208 written lessons are bundled into one browser file: 2.4 MB raw, about 700 KB compressed.

- **Lesson pages and Practice load that file directly.** This happens because the browser-side lesson views look their lesson up in the whole course.
- **Most other pages load it in the background.** Home, subject pages, Cheatsheets, Lab and Components all do, because Next.js preloads the code behind the lesson links on screen.

A first visit on a phone costs about 1.1 MB of script, and lesson pages show about 0.6 s of main-thread blocking at 4× CPU.

The visitors this matters for most arrive cold, from Google or a shared link, on a phone.

## Goal

- **Lesson pages:** a lesson page downloads only its own lesson's content, plus the engine code its kind of lesson needs.
- **Every page except Practice:** none of them downloads any lesson's content, either directly or through link preloading.
- **Practice:** it keeps loading the full question bank, but only once the visitor is on Practice.

## Non-goals

- **Practice loading only the cards that are due.** It's possible later; it's a bigger change.
- **The 9.6 MB SQL engine (PGlite).** It already loads only on SQL lessons and SQL practice cards, and it is cached afterwards.
- **Lesson content and UI changes.**
- **Server-side changes, and new dependencies.**

## Anti-goals (failure even if the bytes go down)

- **Lesson text missing from the page's HTML.** Google indexes it, and #197 depends on it.
- **A visible blank, flash or jump on a lesson page's first load.**
- **A long placeholder when moving between lessons on a normal connection.**
- **Progress, predictions, task state or practice cards behaving differently**, including cards created from lesson predictions.
- **A lesson that fails to load and leaves a dead page with no way out.**

## What was found (recon, 31 Dec)

### Browser files that reach the whole course

These are browser-side ("use client") files, or files they import, that pull in the whole content package (`@tintelix/content`):

- **The five lesson views:** LessonPlayer, SqlLessonView, ApiLessonView, ShellLessonView, DsaLessonView. Each takes a `slug` and calls `getLesson`/`getSqlLesson`/…/`getDsaLesson` plus `dsaCode`.
- **WhichPattern** on the DSA "which pattern" page uses `getDsaLesson` to show the lesson a chain of answers ends at.
- **PracticeList,** rendered by DsaLessonView, uses `LEETCODE` and `leetcodeUrl`.
- **The prediction recorder,** used by the SQL, API and Linux walkthroughs and the DSA view. It uses `lessonSteps()`, `learnCards` and `dsaLessons`.
- **Practice:** its data module and its DSA cards use the full index. That is expected; only Practice uses it.

### Why lesson data can't be sent as plain props

The lesson page (a server component) already finds the lesson, then passes only the slug.

Lessons hold functions:
- diagram lessons' `model.run`;
- DSA `algos`;
- some SQL, API and Linux checks.

So a lesson can't be sent from server to browser as plain props.

### The spike

A throwaway build was run under Next 16 with Turbopack. A browser component did `use(promise of import("lesson file"))` inside `<Suspense>`. It showed:

- **The lesson is in the HTML.** The prerendered HTML holds the lesson content inline, with no placeholder.
- **Each lesson file is a separate chunk,** and the page's script tags don't reference it.
- **Hydration waits without visible change.** With the lesson file slowed by 1.5 s, the server HTML stayed visible and hydration finished cleanly once it arrived. There were no console errors.
- **Moving between lessons shows the Suspense fallback briefly,** unless the next file was fetched in advance and the cached promise carries `status: "fulfilled"` and `value`. Then nothing flashes.

## Approaches considered

1. **One file per lesson, loaded on demand (chosen).**
   - How: a table of loaders, one per lesson, each a dynamic `import()` of that lesson's own module(s). The lesson page's browser component loads its lesson through it, inside Suspense.
   - Pros: the biggest saving; every lesson page and every other page benefits; the server HTML is unchanged.
   - Costs: one table to keep in step with the course, which a test enforces. Hydration of the lesson area also waits for one small file.
2. **One file per subject.**
   - How: same mechanism, keyed by subject.
   - Pros: fewer entries.
   - Cons: a lesson page still downloads its whole subject. System design alone is about 40% of the course.
3. **Only stop link preloading from pulling the course.**
   - How: `prefetch={false}` on lesson links, or similar.
   - Pros: cheap.
   - Cons: lesson pages and Practice keep the full 700 KB, and every lesson click gets slower.

## Design

### 1. The loader table (content package)

**A new entry point `@tintelix/content/lessons`** (a new file in the content package). It imports no lesson module statically: types only, plus one dynamic `import()` per lesson.

```ts
export type LoadedLesson =
  | { kind: "diagram"; lesson: Lesson }
  | { kind: "sql"; lesson: SqlLesson }
  | { kind: "api"; lesson: ApiLesson }
  | { kind: "linux"; lesson: ShellLesson }
  | { kind: "dsa"; lesson: DsaLesson; code: DsaCode };
export function hasLesson(home: string, slug: string): boolean;
export function loadLesson(home: string, slug: string): Promise<LoadedLesson>; // rejects for an unknown key
```

**Keys** are `"<home>/<slug>"`, the lesson page's own path. Each entry imports that lesson's own module(s):
- `lesson.ts` for diagram, SQL, API and Linux lessons;
- `lesson.ts`, `algo.ts` and `listings.ts` for DSA lessons.

`DsaCode` is the type of one `dsaCode` entry: `{ algos: Record<string, Algo>; listings: Record<string, { ts: string; py: string }> }`. A DSA entry builds the same `{ algos, listings }` object that `dsaCode[slug]` holds, from the same modules.

**The table is written once by a generator script**, kept in the repo, which reads the content index. It is checked by a test, so a lesson added without its line fails the suite with a message saying what to add. For every written lesson of every kind, the test checks:
- there is exactly one key;
- the loaded `lesson` is the identical object the index exports;
- `kind` is right;
- for DSA, `code.algos` and `code.listings` are the identical objects in `dsaCode[slug]`;
- there are no extra keys.

### 2. Light entry point `@tintelix/content/light`

This holds the small, lesson-free things the browser still needs:
- `learnCards`;
- `SUBJECT_TITLES` (subject id → title);
- `LEETCODE` and `leetcodeUrl`;
- `WHICH_PATTERN` and `WHICH_PATTERN_START`.

None of its modules may import the content index or any lesson.

`SUBJECT_TITLES` is a literal map. A test checks it against `subjects`: the same ids and the same titles.

### 3. Browser side of a lesson page

**A new browser component `LessonHost({ home, slug, components, next })`.** It renders an error boundary, then `<Suspense>`, then an inner component that does `use(lessonFile(home, slug))` and renders the right view for `kind`.

**The views take the lesson, not a slug:**

| View | New props |
|---|---|
| `LessonPlayer` | `{ lesson, components }` |
| `SqlLessonView` | `{ lesson, makeClient? }` |
| `ApiLessonView` | `{ lesson, open? }` |
| `ShellLessonView` | `{ lesson }` |
| `DsaLessonView` | `{ lesson, code }` |

Cheatsheet links use `lesson.slug`. None of them imports `@tintelix/content` any more.

**`components`** are the diagram lesson's component cards. They are plain JSON, chosen on the server from the lesson's `components` ids, in that order, skipping unknown ids as today.

**`lessonFile(home, slug)`** caches one promise per key. When the promise settles, it records `status`/`value` (or `status`/`reason`) on the promise itself, so a warmed lesson renders without suspending. A rejected promise is dropped from the cache, so a retry imports again. Load failures are wrapped in a `LessonLoadError` carrying the key.

**The lesson page** (a server component) keeps choosing the lesson, header and list as today. It renders `LessonHost` with:
- the diagram lesson's components;
- `next`: the next available lesson in this subject's teaching order, if any, as `{ home, slug }`.

`key={lesson.id}` stays, so moving between lessons remounts.

**The fallback** shows only in the lesson area, never in the header or list, and only during client-side moves whose file isn't ready. It is a status line, "Loading lesson…" (`role="status"`), in a box sized like the lesson area's top, so the page doesn't jump.

**The error state** appears only for load failures; other errors rethrow to the parent as today. It reads:
- **Heading:** "This lesson didn't load"
- **Line:** "Check your connection, then try again."
- **Buttons:** "Try again" (imports again) and "Reload the page".

It has `role="alert"`.

**Warming.** After the lesson renders, the page fetches `next`'s file once the browser is idle (with a timeout fallback where idle callbacks don't exist). Pointing at or focusing any same-site link on a lesson page whose path is a lesson (`hasLesson`) fetches that lesson's file. This happens once per key; failures are silent, because the real load will show the error state. Warming never runs on the server.

### 4. The prediction recorder

`recordPrediction(store, lesson, stepId, chosen, correct, now?)` now takes the lesson the caller already has, as `{ id, home, topic }`:
- the card's subject is `SUBJECT_TITLES[home] ?? home`, the same value `lessonSteps()` gave;
- the card's topic is the lesson's topic;
- `learnCards` comes from the light entry;
- attempt and card behaviour are unchanged.

The DSA backfill, which needs every DSA lesson, moves into a Practice-only module. Practice calls it exactly as now.

### 5. WhichPattern

**The DSA guide page (server) passes `ends`.** It holds, for each lesson a quiz answer can end at, keyed by the slug used in `WHICH_PATTERN`: `{ slug, topic, title, card?, steps: { [stepId]: { id, title, part? } } }`, for the referenced steps only.

WhichPattern renders exactly what it renders today from that, and imports `WHICH_PATTERN`/`WHICH_PATTERN_START` from the light entry.

### 6. PracticeList

PracticeList imports `LEETCODE`/`leetcodeUrl` from the light entry. Nothing else changes.

### 7. Practice

The Practice page renders a light browser component. It loads the current Practice view with `next/dynamic`; SSR stays on, so the server HTML is unchanged. Its loading state is the same markup Practice shows today while it reads the device's data, so nothing jumps.

Preloading `/practice` from another page then fetches only the light component.

### 8. Guards

- **Unit test, imports:** no browser-side file reaches `@tintelix/content` (the root entry) through static imports. The test walks "use client" files and their local imports, skipping type-only imports and dynamic `import()`. Practice is the one allowed exception, and the test names it: files reached only through Practice's `next/dynamic` boundary aren't walked, because dynamic imports are skipped.
- **Unit test, the loader table** (§1).
- **Unit test, `SUBJECT_TITLES`** (§2).
- **Unit tests:** `lessonFile` caching, status fields, dropping rejections, and `LessonLoadError`.
- **Unit tests:** `LessonHost` renders each kind, the error state, Try again, and rethrowing non-load errors.
- **Unit tests:** the recorder and WhichPattern behave as before.
- **Smoke flow `lesson_split_flow`:**
  - A diagram, a SQL and a DSA lesson page each ship no script containing another lesson's text.
  - Home, a subject page, Cheatsheets and Components, after 3 s idle with preloading, have downloaded no script containing lesson text from any of five subjects.
  - A lesson page's HTML contains its first step's title.
  - Moving to the next lesson via the sidebar shows that lesson, with no "Loading lesson…" seen once it was warmed.
  - Blocking a lesson's file shows the error state; unblocking and pressing Try again shows the lesson.
- **Existing smoke flows** keep passing. `light_pages_skip_engine` keeps passing.
- **The PR reports before/after weights** from the audit tool (`/tmp/audit/weight.py`) for the same 15 pages.

## Constraints

- No new dependencies.
- Unsigned commits.
- Don't commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`.
- Don't run prettier.
- Keep existing behaviour: progress, walk steps, task links (`takeTaskLink`), prediction cards, Practice.
- Keep the stored card fields byte-identical (`subject`, `topic`, `level`, `lessonId`).

## Left to the builder

- File names and the generator's form.
- The fallback box's exact size.
- The idle-callback timeout. The builder's call: 1500 ms.
- How the existing view tests get their lesson. The builder's call: import it from the content index in the test.

## Amendments made during the build (31 Dec)

### No Suspense boundary and no "Loading lesson…" placeholder

This supersedes §3's fallback and its copy.

The production build showed that React sends any Suspense boundary larger than about 12.8 KB (`progressiveChunkSize`) as a placeholder plus a hidden copy, which an inline script swaps in, even when the content is ready. Every lesson is larger than that. So the prerendered pages carried "Loading lesson…", and the lesson stayed hidden until that script ran. The spike's lesson was tiny, so the spike didn't show this.

`LessonHost` therefore has no boundary of its own. As a result:
- **On the server,** rendering waits for the lesson and writes it into the page.
- **On first load in the browser,** the server HTML stays in place until the lesson file arrives, then hydrates.
- **Moving between lessons** keeps the current page on screen until the next lesson is ready. Warming (§3) makes that wait close to zero in normal use.

The error state is unchanged.

### A failed file stays failed until "Try again"

This supersedes §3's "a rejected promise is dropped from the cache".

When a failed file was dropped at once, React's render after the rejection asked again and started a fresh download every time. The error never surfaced, and the smoke test saw the same file requested 25 times in 5 s.

Now:
- A failure stays in the cache until "Try again" clears it (`forgetLessonFile`).
- Only a failed early fetch (`warmLesson`) clears itself, so opening the lesson still tries once more.
