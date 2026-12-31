# Protecting progress: backup, restore, keep, start over (audit item 4)

Approved by Taral on 31 Dec 2026 ("Next" after the design message, which chose **combine** for restoring).

## Why

Everything a learner builds lives only in this browser's storage. That covers:
- lesson steps and walkthrough steps;
- SQL, API and Linux task progress;
- DSA predictions and LeetCode ticks;
- Practice cards and every answer;
- Design Lab builds;
- choices such as code language.

There is no server copy and no settings page. The only mention is the lesson sidebar line "Progress is saved in this browser."

There are three ways a learner loses it today:
- **Safari deletes all of a site's script-written storage** (IndexedDB and localStorage) after 7 days of using Safari without opening that site. Every visit resets the clock, and Home Screen web apps are exempt.
- **Browsers may clear "best-effort" storage when space runs low**, unless the site's storage is in persistent mode.
- **A new device or browser starts empty**, so a learner moving from a phone to a laptop starts over.

On asking the browser to keep the data (`navigator.storage.persist()`):
- **Safari** grants it on heuristics such as being opened as a Home Screen web app, so in a normal Safari tab it won't stop the 7-day deletion.
- **Chrome and Edge** grant or refuse it silently.
- **Firefox** asks the learner with a prompt.

So the site must never send the request unasked, and a downloaded backup file is the protection that works everywhere.

## Goals

- **A "Your progress" page at `/progress`** shows what this browser keeps and offers four actions: download a backup, restore from a backup (combining it in), keep my progress on this device, and start over.
- **A backup holds everything the store holds:** progress, prefs, attempts and cards. Restoring it in any browser on any device gives that browser the progress back.
- **Restoring combines, so nothing done on either side is lost.**
- **Learners can find the page** from the lesson sidebar note, Practice and Home.
- **Practice shows one quiet line**, "Back up your progress", when this browser has progress and no backup in the last 7 days.

## Non-goals

- **Accounts, server sync, cloud storage, or automatic backups to a file.**
- **Backing up the colour theme.** It's a display choice kept in localStorage, and it isn't progress.
- **Restoring to an older state** (replace mode).
- **New dependencies.**

## Anti-goals (failure even if it works)

- **A restore that loses anything** this browser already had, or anything in the backup.
- **A half-written restore or clear** if the tab closes or storage fails midway. Each one is one transaction: all of it or none of it.
- **Clearing anything without a second, deliberate press.**
- **A permission prompt the learner didn't ask for.**
- **A damaged or foreign file** that changes anything or crashes the page.
- **Promising protection that doesn't exist**, for example saying the keep request protects against Safari's 7 days.

## The backup file

The file name is `tintelix-progress-YYYY-MM-DD.json`, using the learner's local date. The content is JSON, pretty-printed with two-space indents:

```json
{
  "app": "tintelix",
  "kind": "progress-backup",
  "version": 1,
  "exportedAt": "2026-12-31T17:30:00.000Z",
  "progress": [ /* LessonProgress */ ],
  "prefs": [ { "key": "...", "value": ... } ],
  "attempts": [ /* Attempt */ ],
  "cards": [ /* CardState */ ]
}
```

### Reading a file

Reading a file gives either the backup or one reason it can't be used:

| Reason | When |
|---|---|
| `not-backup` | Not JSON, or `app`/`kind` are wrong. |
| `newer` | `version` is a number greater than 1. |
| `damaged` | `version` is 1, but any field or record has the wrong shape. |

**Record shapes are checked field by field** against the store's types:
- `LessonProgress`: `lessonId` is a non-empty string; `furthestStep` and `lastStep` are integers ≥ 0; `done` is a boolean; `updatedAt` is a string; `walkStep`, when present, is an integer ≥ -1.
- `Attempt`: `questionId`, `source` (one of "practice", "task", "predict") and `at` are strings; `correct` is a boolean; `ms` is a number; `synced` is a boolean; `answer` can be any value.
- `CardState`: every field has the store type, and `lastReview` is a string or null.
- Prefs: `key` is a non-empty string; `value` can be any JSON value.
- Unknown extra fields on a record are dropped.

## Combining a backup into this browser

All of this happens in one readwrite transaction over the four stores.

| Data | Rule |
|---|---|
| Progress (by `lessonId`) | Only on one side: keep it. On both: `furthestStep` = max; `done` = either; `walkStep` = max of those present (absent if neither has it); `lastStep` and `updatedAt` from the side with the later `updatedAt` (this browser on a tie). |
| Cards (by `questionId`) | Only on one side: keep it. On both: keep the card with more `reps`; on a tie, the later `lastReview` (null counts as oldest); then this browser's. |
| Attempts | Add every backup attempt that this browser doesn't already have. Two attempts are the same when `questionId`, `source`, `at` and the JSON of `answer` match. |
| Prefs (by `key`) | Missing here: take the backup's. Keys matching `sql-tasks:*`, `api-tasks:*`, `linux-tasks:*` and `dsa.leetcode` are lists: join them, this browser's items first, then the backup's new ones. Keys matching `dsa.predict.*` are maps: join them, with this browser's answer kept where both have one. Every other key keeps this browser's value (Lab builds, `dsa.lang`, `practice.new`, `backup.last`). |

The combine is a pure function, `mergeSnapshots(here, backup) → here'`, unit-tested on its own; the store writes its result.

## The store

These are added to `Store` in `packages/store`:
- `snapshot(): Promise<StoreSnapshot>` reads `{ progress, prefs, attempts, cards }` in one read transaction. The empty snapshot comes back when storage is unavailable.
- `mergeIn(backup: StoreSnapshot): Promise<boolean>` combines inside one transaction. It returns false when storage is unavailable or the transaction fails, and then nothing changes.
- `clearAll(): Promise<boolean>` clears the four stores in one transaction, returning false the same way.

## The page: `/progress`, "Your progress"

The lead line reads: "Everything you do here is saved in this browser only. Back it up to keep it safe or move it to another device."

**What's saved here** shows a row of counts:
- lessons started (progress records) and finished (`done`);
- Practice cards;
- answers;
- Design Lab builds (pref keys starting `lab:`, plus `lab-free`);
- last backup ("never", or a date from `backup.last`).

**Download a backup** downloads the file and sets `backup.last` to now. The page then says "Downloaded tintelix-progress-YYYY-MM-DD.json. Keep it somewhere safe, like your files or email."

**Restore from a backup:**
- A file picker accepts `.json`.
- On success it shows a preview: "Backup from 31 Dec 2026: 24 lessons, 80 Practice cards, 312 answers, 3 Design Lab builds.", with "Add to this browser" and "Cancel".
- Adding shows "Added. This browser now has N lessons and M Practice cards." and refreshes the counts.
- The three failure reasons show these messages, and nothing changes:
  - `not-backup`: "That file isn't a Tintelix progress backup."
  - `newer`: "That backup is from a newer version of Tintelix. Reload this page, then try again."
  - `damaged`: "That backup is damaged, so nothing was changed."
- If the write fails: "This browser couldn't save it, so nothing was changed."

**Keep my progress on this device:**
- It sends `navigator.storage.persist()` only when the button is pressed.
- If `persisted()` is already true, the section reads "This browser is keeping your progress even when space runs low." and has no button.
- If the browser has no `navigator.storage.persist`, the section shows only the Safari note.
- After pressing:
  - true: "Done. This browser will keep your progress even when space runs low."
  - false: "This browser didn't agree. It still saves your progress, but may clear it when space runs low. A backup keeps it safe either way."
- The Safari note is always shown: "In Safari, saved progress is cleared after 7 days of using Safari without opening Tintelix. A visit resets the clock. To keep it for good, download a backup or, on iPhone and iPad, add Tintelix to your Home Screen (Share, then Add to Home Screen)."

**Start over:**
- The first press opens a confirm panel: "This clears every lesson's progress, your Practice cards and answers, and your Design Lab builds in this browser. It can't be undone."
- The panel offers "Download a backup first", "Clear everything" and "Cancel".
- "Clear everything" calls `clearAll()` and removes localStorage keys starting `lab-stash:`. It then shows "Cleared. This browser is starting fresh." and the counts reset.
- The theme is kept.

**When storage is unavailable** (blocked or private browsing), the page shows "This browser isn't saving progress: its storage is blocked or turned off." Download, restore and start over are disabled.

**Accessibility:**
- Every result message goes in a polite live region.
- The confirm panel moves focus to its first button.
- Buttons are real `<button>`s, and the file picker has a visible label.

**Metadata:** `pageMeta({ title: "Your progress", description: "Back up, restore or clear the progress this browser keeps, and ask it to keep it.", path: "/progress" })`. Added to the sitemap's static paths and the SEO test's route table.

## Links to the page

- **Lesson sidebar:** "Progress is saved in this browser. Back it up" (link).
- **Home:** a line at the end, "Your progress is saved in this browser. Back it up or move it" (link).
- **Practice:**
  - The storage-blocked note gains "What this means" (link).
  - The nudge line: "Your progress is only in this browser. Back it up". It shows when there's at least one progress record or card, and `backup.last` is missing or more than 7 days old.

## Constraints

- No new dependencies.
- Commits are unsigned.
- Don't commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md`, `apps/web/e2e/__pycache__` or `zz-spike/`.
- Don't run prettier.
- No browser file may import the content root (the bundle guard). The page imports no course content.
- Stored record shapes and keys are unchanged.

## Approaches considered

1. **Combine on restore (chosen).** Nothing on either side is lost, and restoring into an empty browser is a plain restore. It can't roll back to an older state.
2. **Replace on restore.** It's simplest to explain, but can silently erase newer progress, so it would need a strong warning. Taral chose combine.
3. **Automatic or cloud backup.** It needs accounts or a server. Out of scope.

## Left to the builder

- Component and file names.
- Layout details, within the site's existing page styles (`page narrow`, cards, `btn`).
- How the download is triggered. The builder's call: a Blob, `URL.createObjectURL`, and an `<a download>` click.
- The builder's call: the date in the preview uses the learner's locale, with month spelled out ("31 Dec 2026").
