# Protecting Progress Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Learners can download a backup of everything this browser keeps, combine a backup back in on any device, ask the browser to keep their data, and start over, all from a new "Your progress" page that is linked where progress is mentioned.

**Architecture:**
- The store package gains three things: a backup file format (write and validate), a pure `mergeSnapshots`, and three store methods (`snapshot`, `mergeIn`, `clearAll`), each running in one transaction.
- The web app gains `/progress`: a client `ProgressView` with four sections, plus small helpers for counts, file names and the 7-day nudge.
- Links come from the lesson sidebar, Home and Practice.

**Tech Stack:** TypeScript, idb (IndexedDB), React 19 / Next.js 16 App Router, Vitest (jsdom, fake-indexeddb, Testing Library), Python Playwright smoke tests.

**Spec:** `docs/superpowers/specs/2026-12-31-progress-backup-design.md`

## Global Constraints

- No new dependencies.
- Commits are unsigned: `git -c commit.gpgsign=false commit`.
- Don't commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md`, `apps/web/e2e/__pycache__` or `zz-spike/`.
- Don't run prettier.
- No browser file may import `@tintelix/content` (the bundle guard). The page imports no course content.
- Stored record shapes and keys stay unchanged. The new pref key is `backup.last` (an ISO string).
- The backup file is `{ app: "tintelix", kind: "progress-backup", version: 1, exportedAt, progress, prefs, attempts, cards }`, named `tintelix-progress-YYYY-MM-DD.json` with the learner's local date, and written as JSON with two-space indents.
- Every copy string in the spec's "The page" and "Links to the page" sections is used exactly as written there.

## Review Focus

1. **The same backup restored twice.** Expected: no duplicate answers and no change in counts. Tested in Task 2 (`mergeIn` twice).
2. **A file that isn't a backup at all** (an image, a 1 MB text file, an empty file). Expected: the `not-backup` message and no change. Tested in Task 1 (`readBackup` on binary, empty and large input) and Task 4 (picking a non-JSON file).
3. **Start over while a Lab build sits in its leftover localStorage copy (`lab-stash:*`).** Expected: the build doesn't come back after clearing. Tested in Task 4.
4. **A backup whose pref values have unexpected shapes** (a task list that isn't an array, a prediction map that's a string). Expected: combining doesn't throw, and this browser's value is kept (the backup's when this browser has none). Tested in Task 1.
5. **Storage blocked or private browsing.** Expected: the page explains it and disables download, restore and start over, with no crash. Tested in Task 4.

---

### Task 1: The backup file and the combine rules

**Files:**
- Create: `packages/store/src/backup.ts`, `packages/store/src/merge.ts`
- Modify: `packages/store/src/index.ts` (re-export both)
- Test: `packages/store/src/backup.test.ts`, `packages/store/src/merge.test.ts`

**Interfaces:**
- Produces:
  - `interface StoreSnapshot { progress: LessonProgress[]; prefs: { key: string; value: unknown }[]; attempts: Attempt[]; cards: CardState[] }`
  - `const BACKUP_VERSION = 1`
  - `toBackupFile(s: StoreSnapshot, exportedAt: Date): string`, which returns the JSON text.
  - `readBackup(text: string): { ok: true; snapshot: StoreSnapshot; exportedAt: string } | { ok: false; reason: "not-backup" | "newer" | "damaged" }`
  - `mergeSnapshots(here: StoreSnapshot, backup: StoreSnapshot): StoreSnapshot`. Its `attempts` is `[...here.attempts, ...new ones]`, in that order, so the caller adds `attempts.slice(here.attempts.length)`.

- [ ] **Step 1: Write the failing tests.**
  - `backup.test.ts`:
    - `"writes and reads back the same snapshot"`: a snapshot with one record of each kind, plus a `walkStep` record and one without, round-trips through `toBackupFile` → `readBackup` with `toEqual`. Also `exportedAt` is `"2026-12-31T17:30:00.000Z"`, `version` is 1, and the text contains `\n  "app": "tintelix"`.
    - `"refuses what isn't a backup"`: `readBackup("")`, `readBackup("\u0089PNG\r\n")`, `readBackup("x".repeat(1_000_000))`, `readBackup("[]")`, `readBackup('{"app":"other","kind":"progress-backup","version":1}')` and `readBackup('{"app":"tintelix","kind":"notes","version":1}')` each return `{ ok: false, reason: "not-backup" }`.
    - `"says a newer backup is newer"`: version 2 gives `"newer"`.
    - `"calls a wrong record damaged"`: one case per rule gives `"damaged"`:
      - a progress record with `furthestStep: -1`;
      - a missing `lessonId`;
      - `walkStep: 1.5`;
      - an attempt `source: "quiz"`;
      - a card whose `lastReview` is a number;
      - a pref with `key: ""`;
      - `progress` not an array.
    - `"drops unknown fields"`: a progress record with an `extra` field reads back without it.
  - `merge.test.ts`:
    - `"keeps everything that is only on one side"`
    - `"combines a lesson on both sides"`. With here `{ furthestStep: 3, lastStep: 1, done: false, updatedAt: "2026-12-30T…", walkStep: 2 }` and backup `{ furthestStep: 5, lastStep: 4, done: true, updatedAt: "2026-12-31T…" }`, expect `{ furthestStep: 5, lastStep: 4, done: true, updatedAt: backup's, walkStep: 2 }`. Also: the same `updatedAt` takes this browser's `lastStep`, and neither side having a `walkStep` leaves no `walkStep` key.
    - `"keeps the more practised card"`, covering three cases: more `reps` wins; on equal reps the later `lastReview` wins, with `null` oldest; on a full tie this browser's card wins.
    - `"adds only answers this browser doesn't have"`: duplicates are matched on `questionId`, `source`, `at` and the JSON of `answer`. Expect `attempts` to be here's, then the backup's new ones, in backup order.
    - `"joins task lists and LeetCode ticks, this browser's first"`, using `sql-tasks:sql-select`, `api-tasks:x`, `linux-tasks:y` and `dsa.leetcode`. For example, `["a","b"]` and `["b","c"]` give `["a","b","c"]`.
    - `"joins prediction maps, keeping this browser's answer"`: `dsa.predict.dsa-hashing` with `{ buckets: 1 }` and `{ buckets: 0, "one-pass": 2 }` gives `{ buckets: 1, "one-pass": 2 }`.
    - `"keeps this browser's value for every other pref"`, using `lab:recipe-rush`, `lab-free`, `dsa.lang`, `practice.new` and `backup.last`. When this browser has none, the backup's value is taken.
    - `"keeps this browser's value when a list or map has the wrong shape"`: here `sql-tasks:x` is `"oops"` and the backup's is `["a"]`, giving `"oops"`. Here `dsa.predict.z` is `{a:1}` and the backup's is `"bad"`, giving `{a:1}`. Neither throws.
    - `"leaves its inputs unchanged"`: deep-freeze both inputs, and the merge doesn't throw.
- [ ] **Step 2: Run** `timeout 300 pnpm vitest run packages/store/src/backup.test.ts packages/store/src/merge.test.ts`. Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** `backup.ts` and `merge.ts`, and re-export them from `index.ts`. Validators are hand-written type guards, with no new dependencies. List keys use the regex `/^(sql|api|linux)-tasks:/` or the exact key `dsa.leetcode`; map keys use `/^dsa\.predict\./`. A map is a plain object whose values are all numbers.
- [ ] **Step 4: Run the same command.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(store): a backup file and the rules for combining one in`.

### Task 2: Store methods: snapshot, mergeIn, clearAll

**Files:**
- Modify: `packages/store/src/index.ts`
- Test: `packages/store/src/store.test.ts` (new `describe` blocks)

**Interfaces:**
- Consumes: `StoreSnapshot` and `mergeSnapshots` from Task 1.
- Produces, on `Store`:
  - `snapshot(): Promise<StoreSnapshot>`, which returns empty arrays when storage is unavailable;
  - `mergeIn(backup: StoreSnapshot): Promise<boolean>`;
  - `clearAll(): Promise<boolean>`.

- [ ] **Step 1: Write the failing tests** (`fake-indexeddb` stores, as the file already does).
  - `"snapshot reads everything the store holds"`: after `saveStep`, `setPref`, `addAttempt` and `putCard`, the snapshot holds each of them.
  - `"mergeIn combines a backup in, and twice changes nothing more"`: two calls with the same backup leave identical `snapshot()`s, and the answer count goes up once.
  - `"mergeIn changes nothing when a write fails"`: a backup whose second progress record has no `lessonId` (cast past the type) returns `false`, and `snapshot()` equals the snapshot from before.
  - `"clearAll empties every store"`
  - `"say false and change nothing without storage"`: with `openStore(null)`, `mergeIn` and `clearAll` are `false` and `snapshot()` is empty.
- [ ] **Step 2: Run** `timeout 300 pnpm vitest run packages/store`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `snapshot` uses one `readonly` transaction over the four stores.
  - `mergeIn` uses one `readwrite` transaction: it reads all four, calls `mergeSnapshots`, puts `progress`, `prefs` and `cards`, adds the new attempts, then `await tx.done`. Any throw gives `false`, after aborting the transaction if it is still open.
  - `clearAll` uses one `readwrite` transaction that clears all four.
- [ ] **Step 4: Run it.** Expected: PASS. Then run `pnpm typecheck`. Expected: exit 0, since the other `Store` implementations (test doubles spreading `store`) still compile.
- [ ] **Step 5: Commit** `feat(store): read everything, combine a backup in, clear it all — each in one transaction`.

### Task 3: Page helpers: counts, file name, download, nudge

**Files:**
- Create: `apps/web/ui/progress/backup.ts`
- Test: `apps/web/ui/progress/backup.test.ts`

**Interfaces:**
- Consumes: `Store`, `StoreSnapshot`, `toBackupFile` (Tasks 1–2).
- Produces:
  - `interface ProgressCounts { started: number; finished: number; cards: number; answers: number; builds: number; lastBackup: string | null }`
  - `progressCounts(s: StoreSnapshot): ProgressCounts`. Builds are prefs whose key starts with `lab:`, plus `lab-free`. `lastBackup` is the `backup.last` value when it's a string.
  - `backupFileName(now: Date): string`, giving `tintelix-progress-YYYY-MM-DD.json` from the local date.
  - `downloadBackup(store: Store, now: Date, save?: (name: string, text: string) => void): Promise<string>`. It writes the file through `save` (default: Blob, `URL.createObjectURL`, `<a download>` click, revoke), sets `backup.last` to `now.toISOString()`, and returns the file name.
  - `BACKUP_PREF = "backup.last"`
  - `needsBackup(s: StoreSnapshot, now: Date): boolean`. It is true when there's at least one progress record or card, and `backup.last` is missing, not a date, or more than 7 days (7 × 24 h) before `now`.

- [ ] **Step 1: Write the failing tests:**
  - `"counts lessons, cards, answers and Lab builds"`
  - `"names the file by the local date"`: `new Date(2026, 0, 5, 23, 30)` gives `tintelix-progress-2026-01-05.json`.
  - `"downloads the whole store and remembers when"`: `save` receives the name and a text that `readBackup` reads back to the store's snapshot, and then `backup.last` is set.
  - `"asks for a backup only when there's progress and none in 7 days"`: no data → false; progress and no backup → true; a backup 6 days ago → false; 8 days ago → true; a garbage `backup.last` → true.
- [ ] **Step 2: Run** `timeout 300 pnpm vitest run apps/web/ui/progress/backup.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(progress): counts, the backup's file name, the download and when to nudge`.

### Task 4: The "Your progress" page

**Files:**
- Create: `apps/web/ui/progress/ProgressView.tsx`, `apps/web/ui/progress/progress.css`, `apps/web/app/progress/page.tsx`
- Modify: `apps/web/app/sitemap.ts` (`STATIC_PATHS` adds `"/progress"`), `apps/web/app/seo.test.ts` (adds the `/progress` route)
- Test: `apps/web/ui/progress/ProgressView.test.tsx`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:
  - `ProgressView({ store, now, storage }: { store?: Store; now?: () => Date; storage?: Pick<StorageManager, "persist" | "persisted"> | null })`. Defaults are `getStore()`, `() => new Date()` and `navigator.storage` (or null).
  - The page has metadata `pageMeta({ title: "Your progress", description: "Back up, restore or clear the progress this browser keeps, and ask it to keep it.", path: "/progress" })`.

- [ ] **Step 1: Write the failing tests** (jsdom, `fake-indexeddb/auto`, a fresh `openStore(new IDBFactory())` per test):
  - `"shows what this browser keeps"`: after seeding two lessons (one done), three cards, four answers and one `lab:` build, the counts read 2 started, 1 finished, 3 cards, 4 answers and 1 build, and the last backup reads "never".
  - `"downloads a backup and says so"`: stub `URL.createObjectURL`/`revokeObjectURL`, and spy on anchor clicks. After pressing "Download a backup", the polite status reads `Downloaded tintelix-progress-…json. Keep it somewhere safe, like your files or email.` The last backup no longer reads "never".
  - `"previews a backup, then adds it"`:
    - Pick a `File` holding `toBackupFile` of another store, via `fireEvent.change` on the input labelled "Choose a backup file".
    - The preview text starts "Backup from 31 Dec 2026:" and contains its counts.
    - Press "Add to this browser". The status reads "Added. This browser now has N lessons and M Practice cards.", and the counts update.
  - `"explains a file it can't use, and changes nothing"`: not-backup, newer and damaged files show the three exact messages, and `snapshot()` is unchanged. A PNG-bytes `File` gives the not-backup message.
  - `"cancelling a preview changes nothing"`
  - `"asks the browser to keep data only when pressed"`:
    - With a stub storage where `persisted` resolves false and `persist` resolves true, `persist` hasn't been called before the press. After pressing "Keep my progress on this device", the result text is the spec's "Done. …".
    - With `persist` resolving false, the result is the spec's "This browser didn't agree. …".
    - With `persisted` already true, the "already keeping" line shows and there is no button.
    - With `storage: null`, there is no button.
    - The Safari note shows in every case.
  - `"start over asks twice, then clears everything, keeping the theme"`:
    - Seed data, `localStorage["lab-stash:recipe-rush"]` and the theme key.
    - The first press shows the confirm panel with its exact text, and focus is on "Download a backup first".
    - "Cancel" closes it with nothing cleared.
    - Press again, then "Clear everything". Expect an empty snapshot, the `lab-stash:` key gone, the theme key kept, and the status "Cleared. This browser is starting fresh."
  - `"explains blocked storage and disables the actions"`: with `openStore(null)`, the spec's blocked line shows, and the download button, file input and start over button are disabled.
- [ ] **Step 2: Run** `timeout 300 pnpm vitest run apps/web/ui/progress`. Expected: FAIL.
- [ ] **Step 3: Implement** `ProgressView`.
  - Sections:
    - "What's saved here": a `dl` of counts.
    - "Back up": the download button.
    - "Restore": a visible `<label>` for a `.json` file input, then the preview with "Add to this browser" and "Cancel".
    - "Keep it on this device"
    - "Start over"
  - One `role="status" aria-live="polite"` element holds result messages.
  - The date in the preview uses `toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })`. Tests pin it with the `en-GB`-formatted expectation `"31 Dec 2026"`, so pass the locale explicitly as `"en-GB"`.
- [ ] **Step 4: Add the page, metadata, sitemap path, SEO route and styles.** `progress.css` reuses the site's tokens and imports nothing new. Then run `timeout 300 pnpm vitest run apps/web/ui/progress apps/web/app`. Expected: PASS, with the SEO route-walk and bundle guard green.
- [ ] **Step 5: Commit** `feat(progress): a Your progress page — back up, restore, keep, start over`.

### Task 5: Links and the Practice nudge

**Files:**
- Modify: `apps/web/ui/lesson/LessonList.tsx`, `apps/web/app/page.tsx`, `apps/web/ui/practice/PracticeView.tsx`, `apps/web/ui/practice/practice.css`, `apps/web/app/globals.css`
- Test: `apps/web/ui/lesson/LessonList.test.tsx` (create if missing), `apps/web/ui/practice/PracticeView.test.tsx`, `apps/web/app/home-progress.test.tsx`

**Interfaces:**
- Consumes: `needsBackup`, `BACKUP_PREF` (Task 3).

- [ ] **Step 1: Write the failing tests:**
  - `"the lesson list says where progress is kept and links to back it up"`: the side note's text is "Progress is saved in this browser. Back it up", and its link goes to `/progress`.
  - `"Home ends with where progress is kept"`: rendering `Home()` gives a link "Back it up or move it" to `/progress`, inside the line "Your progress is saved in this browser. Back it up or move it".
  - In `PracticeView.test.tsx`:
    - `"nudges a backup when there's progress and none in 7 days"`: with one saved step and no backup, the line "Your progress is only in this browser. Back it up" shows, linking to `/progress`. With `backup.last` one day ago, it's absent. With no data, it's absent.
    - `"the blocked-storage note links to what it means"`: with `openStore(null)`, the note contains a "What this means" link to `/progress`.
- [ ] **Step 2: Run** `timeout 300 pnpm vitest run apps/web/ui/lesson/LessonList.test.tsx apps/web/ui/practice/PracticeView.test.tsx apps/web/app/home-progress.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** The nudge reads `store.snapshot()` once, alongside Practice's own load, and computes `needsBackup`.
- [ ] **Step 4: Run.** Expected: PASS. Then run `timeout 590 pnpm vitest run apps/web`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(progress): link the page from lessons, Home and Practice, and nudge a backup`.

### Task 6: Smoke flow and full checks

**Files:**
- Modify: `apps/web/e2e/lesson_smoke.py` (add `progress_flow` after `lesson_split_flow` in the flow list)

- [ ] **Step 1: Write `progress_flow(page)`.**
  - Open `/sql/select`, wait for `SQL_READY`, and step the walkthrough twice with the arrow key, pressing until it answers, as `api_practice_flow` does.
  - Open `/progress`. Expect "1" lessons started.
  - Press "Download a backup" under `page.expect_download()`. The saved file's name matches `tintelix-progress-\d{4}-\d{2}-\d{2}\.json`, and `json.loads` of it has `app == "tintelix"` and a progress record for `sql-select`.
  - Start over: press "Start over", then "Clear everything". Expect "Cleared. This browser is starting fresh." and 0 lessons started.
  - Restore the downloaded file with `set_input_files` on the label "Choose a backup file", then press "Add to this browser". Expect "Added. This browser now has 1 lessons" or the singular wording the code uses, and 1 lesson started.
  - `set_input_files` a temp file containing `not json`. Expect "That file isn't a Tintelix progress backup."
  - Open `/sql/select` and expect the sidebar link "Back it up" to `/progress`.
- [ ] **Step 2: Build and start.**
  - Run `(cd apps/web && timeout 590 pnpm build)`. Expected: exit 0.
  - Start the server: `(cd apps/web && (npx next start -p 3123 > /tmp/start.log 2>&1 &)); sleep 8`.
- [ ] **Step 3: Run the new flow with the related ones.** Run `cp apps/web/e2e/lesson_smoke.py /tmp/smk/ && timeout 400 python3 /tmp/smk/run.py http://localhost:3123 progress_flow practice_flow seo_flow lesson_split_flow light_pages_skip_engine`. Expected: all pass.
- [ ] **Step 4: Run the full smoke suite.** Run `cd apps/web && timeout 3500 python3 e2e/lesson_smoke.py http://localhost:3123`. Expected: every flow passes.
- [ ] **Step 5: Run all checks.** Run `timeout 590 pnpm vitest run`, `pnpm -w run lint` and `pnpm typecheck`. Expected: all green.
- [ ] **Step 6: Commit** `test(e2e): back up, start over and restore in a real browser`.

## Final checks (after Task 6)

- None of the never-commit files are staged.
- Restart the dev server after the build: `(pnpm --filter @tintelix/web dev --port 3123 > /tmp/dev.log 2>&1 &); sleep 30`.
