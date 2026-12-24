# Linux PR 2: Getting around (lessons 2–5) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open lessons 2–5 of the Linux subject (ls, cd, pwd; mkdir, touch; cp, mv, rm; cat, less, head, tail) with the commands, file-system operations and terminal pager they need.

**Architecture:** New file-system operations (mkdir, remove, rename, touch, copy) live in `packages/shell/src/fs.ts` with the same permission checks as PR 1, and log their changes so the file view can mark new, changed and removed entries. Commands are registry entries as before; head and tail add option values to the shared argument parser. `less` returns a pager the terminal drives with the keyboard.

**Tech Stack:** TypeScript 5.9, Zod 4, Vitest 5 (jsdom for UI), Next.js 16, React 19, Python Playwright.

**Spec:** `docs/superpowers/specs/2026-12-24-linux-design.md` (approved 24 Dec 2026; PR 1 merged as #158).

## Global Constraints

- Everything in PR 1's Global Constraints still holds: the machine, NOW, C.UTF-8 sorting, the umask, 80 columns, three output streams, GNU 9.4 and bash 5.2 wording, copy rules, commit trailers.
- GNU's quoting in messages differs by tool and must be copied exactly: `mkdir: cannot create directory ‘X’: …` and `head: invalid number of lines: ‘x’` use curly quotes; `mkdir: created directory 'X'`, `rmdir: failed to remove 'X': …`, `touch: cannot touch 'X': …`, `cp: cannot stat 'X': …`, `rm: cannot remove 'X': …`, `mv: cannot move 'A' to 'B': …` use straight quotes.
- Creating or removing an entry sets its folder's mtime to now; new folders get `0o777 & ~umask`; copies get the source's mode `& ~umask`, the copier's ids and a new mtime; a move keeps the node (owner, mode, mtime).
- Deleting or renaming needs write and search on the folder; in a sticky folder (`/tmp`) only the entry's owner, the folder's owner or root may.
- Lessons: ids `linux-<slug>`; walks of 6–12 steps with a predict and a watch-out; 3–5 tasks; no walk step passes a task; no prediction's answer appears in its step's commands.

## Review Focus

1. `cp -r` or `mv` of a folder into itself (`cp -r shop shop/x`, `mv shop shop/data`) is refused with GNU's message and changes nothing. (Task 3)
2. `rm -r` on a folder holding something the user can't delete stops at that entry, removes what it may, and reports each failure; it never removes the folder itself while it still has entries. (Task 3)
3. `rm -rf /` and `rm -r .` give GNU's safety refusals. (Task 3)
4. A pager left open when the learner switches tasks or resets doesn't swallow keys typed later. (Task 6)
5. Option values given every way GNU takes them (`-n 3`, `-n3`, `-3`, `--lines=3`, `-n +2` for tail) mean the same thing; a bad number gets GNU's message. (Task 4)

---

### Task 1: File-system operations, change marks and mtime checks

**Files:**
- Modify: `packages/shell/src/fs.ts`, `packages/shell/src/tree.ts`, `packages/shell/src/check.ts`
- Test: `packages/shell/src/fs.test.ts`, `packages/shell/src/tree.test.ts`, `packages/shell/src/check.test.ts`

**Interfaces:**
- Produces on `FileSystem`:
  - `mkdir(abs, who, now, umask): { ok: true } | { ok: false; error: FsError }` (EEXIST, ENOENT, ENOTDIR, EACCES with need `create`).
  - `remove(abs, who, now, { dir: boolean }): …` (a file, or with `dir` an empty folder; `ENOTEMPTY` added to `FsError["code"]`; `EISDIR` for a folder without `dir`; EACCES with need `delete` when the folder isn't writable and searchable or the sticky rule refuses).
  - `rename(from, to, who, now): …` (EACCES need `delete` on the source folder or `create` on the target folder; `EINVAL` when moving a folder into itself).
  - `touch(abs, who, now): …` (mtime = now; needs write permission or ownership).
  - `copyFile(from, to, who, now, umask): …` (reads `from`, creates or overwrites `to`).
  - `Change` gains `what: "removed"` with `node: Node` (a snapshot), and every create, remove, rename and touch logs one; a folder's own mtime change isn't logged.
- `explainDenial` handles needs `delete` ("removing files from it needs …", with the sticky bit: "it's sticky: only its owner, the file's owner or root may remove files from it").
- `treeView` marks a path `new` if it exists now and was created, `changed` if it exists and was only modified, and shows it as `gone` (from the snapshot, `change: "gone"`) if it was removed and doesn't exist now; `TreeRow.change` gains `"gone"`.
- `checkShellTask` files check compares a file's mtime last: `"{p} still shows {got date}; it should show {want date}."`.
- [ ] **Step 1: Write the failing tests:** mkdir creates `drwxrwxr-x dev dev` and bumps the parent's mtime; each error code; remove of a file and an empty folder, `ENOTEMPTY`, `EISDIR`; the sticky `/tmp` refuses dev deleting root's file (seed one in the test) with the sticky explanation; rename keeps uid/mode/mtime and refuses a folder into itself with `EINVAL`; touch updates mtime and logs `modified`; copyFile gives `source mode & ~umask` and dev's ids; treeView shows a removed file as `gone` under its open folder and a moved file as `gone` at the old path and `new` at the new; the checker reports `"~/shop/README.md still shows Oct 20 09:30; it should show Nov  1 10:00."`.
- [ ] **Step 2: Run** `pnpm vitest run packages/shell` — Expected: FAIL.
- [ ] **Step 3: Write** the operations, the marks and the mtime check.
- [ ] **Step 4: Run** `pnpm vitest run packages/shell && pnpm typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(shell): make, remove, move, copy and touch, with change marks`.

### Task 2: mkdir, rmdir, touch

**Files:**
- Create: `packages/shell/src/commands/make.ts`, `packages/shell/src/commands/make.test.ts`
- Modify: `packages/shell/src/commands/index.ts`, `packages/shell/src/machine.ts` (program files `mkdir`, `rmdir`, `touch`, `cp`, `mv`, `rm`, `head`, `tail`, `less` in `/usr/bin` with Ubuntu's sizes)

**Interfaces:**
- `mkdir` flags `p` ("make the folders above too, and don't mind if it exists"), `v` ("say each folder made"); `rmdir` flag `p` ("remove the empty folders above too"); `touch` flag `c` ("don't create the file if it isn't there").
- Messages as in Global Constraints; a missing operand prints `{cmd}: missing operand` (touch: `missing file operand`) and `Try '{cmd} --help' for more information.`, exit 1.
- [ ] **Step 1: Write the failing tests** (each message exactly as GNU printed it in the plan's research): `mkdir ~/shop` → `mkdir: cannot create directory ‘/home/dev/shop’: File exists`; `mkdir a/b/c`, `mkdir /opt/x` (with its note); `mkdir -p a/b/c` twice exits 0; `mkdir -v d e`; `mkdir -pv f/g` prints both; `rmdir ~/shop` → `rmdir: failed to remove '/home/dev/shop': Directory not empty`; `rmdir -p f/g`; `touch /opt/x` → `touch: cannot touch '/opt/x': Permission denied`; `touch ~/shop/README.md` changes only the time; `touch -c nope` creates nothing.
- [ ] **Step 2: Run** the test — Expected: FAIL.
- [ ] **Step 3: Write** the commands and register them.
- [ ] **Step 4: Run** `pnpm vitest run packages/shell` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(shell): mkdir, rmdir and touch`.

### Task 3: cp, mv, rm

**Files:**
- Create: `packages/shell/src/commands/move.ts`, `packages/shell/src/commands/move.test.ts`
- Modify: `packages/shell/src/commands/index.ts`

**Interfaces:**
- `cp` flags `r`, `R` ("copy folders and everything in them"), `v` ("say each file copied"); `mv` flag `v` ("say each move"); `rm` flags `r`, `R` ("remove folders and everything in them"), `f` ("ignore missing files and never ask"), `v` ("say each file removed"), `d` ("remove empty folders").
- Several sources need a folder as the last operand (`cp: target 'c': No such file or directory` / `… is not a directory`); a folder target takes the source's name inside it.
- Messages: `cp: missing file operand`, `cp: missing destination file operand after 'x'`, `cp: cannot stat 'x': No such file or directory`, `cp: -r not specified; omitting directory 'x'`, `cp: 'a' and 'a' are the same file`, `cp: cannot create regular file 'd': Permission denied`, `cp: cannot copy a directory, 'a', into itself, 'a/x'`, `-v` → `'a' -> 'b'`; `mv: cannot stat …`, `mv: cannot move 'a' to 'b': Permission denied`, `mv: cannot move 'a' to a subdirectory of itself, 'a/x/a'`, `-v` → `renamed 'a' -> 'b'`; `rm: missing operand`, `rm: cannot remove 'x': No such file or directory | Is a directory | Permission denied`, `-v` → `removed 'x'` / `removed directory 'x'`, `rm: refusing to remove '.' or '..' directory: skipping '.'`, `rm: it is dangerous to operate recursively on '/'` + `rm: use --no-preserve-root to override this failsafe`. Every denial gets its note.
- A file the user can't write, removed without `-f`: rm asks `rm: remove write-protected regular file 'x'? ` on a terminal; this shell can't answer, so it prints the question, keeps the file, and notes "rm asks before removing a file you can't write to; this practice shell can't answer it, so the file stays. rm -f removes it without asking."
- [ ] **Step 1: Write the failing tests** for each message above, plus Review Focus 1–3: `cp -r ~/shop ~/shop/x` and `mv ~/shop ~/shop/data` change nothing; `rm -r` on a folder holding root's file in a sticky folder removes the rest and reports the one it can't, leaving the folder; `rm -rf /` and `rm -r .` refuse.
- [ ] **Step 2: Run** the test — Expected: FAIL.
- [ ] **Step 3: Write** the commands.
- [ ] **Step 4: Run** `pnpm vitest run packages/shell` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(shell): cp, mv and rm`.

### Task 4: Option values, head, tail and less

**Files:**
- Modify: `packages/shell/src/args.ts` (+ test), `packages/shell/src/shell.ts` (`RunResult.pager?: { name: string; text: string }`), `packages/shell/src/machine.ts` (export `moreAccess(after: number, count: number): { text: string; last: number }` continuing the access log)
- Create: `packages/shell/src/commands/read.ts`, `packages/shell/src/commands/read.test.ts`

**Interfaces:**
- `OptionSpec.values?: Record<string, string>` (letters that take a value, and what it means), `OptionSpec.number?: string` (the letter `-NUM` stands for); `parseArgs` result gains `values: Map<string, string>`; `-n 3`, `-n3`, `--lines=3` (with `long: { lines: "n" }`) and `-3` all give `values.get("n") === "3"`; a value missing at the end → `{cmd}: option requires an argument -- 'n'`. `labelArgs` labels the value as its own part (`label: "value"`).
- `head`: `-n N` (default 10), several files with `==> f <==` headers and a blank line between, stdin; `head: cannot open 'x' for reading: No such file or directory`; `head: invalid number of lines: ‘x’`.
- `tail`: `-n N`, `-n +N` (from line N), `-f`: after printing, for `/var/log/shop/access.log` append `moreAccess(…, 3)` as the shop API (no permission check), advance the clock 60 seconds, print the three lines, then note "tail -f keeps showing new lines until you press Ctrl+C. This practice shell waits one minute of its clock, then stops." For any other file, no lines arrive and the same note.
- `less`: not a terminal → prints the file like cat; a terminal → no output, `RunResult.pager = { name, text }`; errors `{name}: No such file or directory`, `{name} is a directory`, permission like cat's.
- [ ] **Step 1: Write the failing tests** for the parser forms (Review Focus 5) and each command's output and messages, with values from GNU's own runs.
- [ ] **Step 2: Run** the tests — Expected: FAIL.
- [ ] **Step 3: Write** them.
- [ ] **Step 4: Run** `pnpm vitest run packages/shell` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(shell): head, tail with -f, and less`.

### Task 5: ls sorting and recursion

**Files:**
- Modify: `packages/shell/src/commands/ls.ts`, `packages/shell/src/commands/ls.test.ts`

**Interfaces:** flags `t` ("newest first"), `S` ("largest first"), `r` ("reverse the order"), `R` ("every folder below too"); ties break by name; `-R` prints a `name:` header for each folder (`.:` with no operand) with a blank line between.
- [ ] **Step 1: Write the failing tests:** `ls -lt ~/shop` puts `scripts` (Oct 28 14:12) before `README.md` (Oct 20); `ls -S ~/shop/data` = `orders.csv  customers.csv  products.csv`; `ls -r ~/shop` reverses; `ls -R ~/shop` = `/home/dev/shop:\nREADME.md  data  scripts\n\n/home/dev/shop/data:\ncustomers.csv  orders.csv  products.csv\n\n/home/dev/shop/scripts:\nbackup.sh\n` (operand as given).
- [ ] **Step 2–5:** run (FAIL), write, run (PASS), commit `feat(shell): ls -t, -S, -r and -R`.

### Task 6: The pager in the terminal

**Files:**
- Modify: `apps/web/ui/shell/Terminal.tsx`, `apps/web/ui/shell/shell.css`, `apps/web/ui/shell/Terminal.test.tsx`

**Interfaces:** When the newest entry has a `pager` and hasn't been closed, the terminal shows 22 lines from the pager's offset and a status line (`:` or `(END)`) in place of the prompt; keys in the input: Space, `f`, PageDown → next page; `b`, PageUp → back a page; Enter, `j`, ArrowDown → one line on; `k`, ArrowUp → one line back; `g`, Home → top; `G`, End → bottom; `q`, Escape → close. Typed characters don't reach the prompt while it's open; closing leaves the entry's line in the transcript, as less's alternate screen does. The read-only `Transcript` shows a pager entry's first page and `:`.
- [ ] **Step 1: Write the failing tests:** a `less` entry opens on line 1 of the access log; Space shows line 23; `G` shows `(END)`; `q` closes it and the prompt is back; typing `x` while it's open doesn't change the input; a new entry (or a new task, Review Focus 4) closes it.
- [ ] **Step 2–5:** run (FAIL), write, run (PASS), commit `feat(web): less pages through files in the terminal`.

### Task 7: Lesson 2, ls, cd, pwd

**Files:** Create `content/linux/ls-cd-pwd/lesson.ts`; modify `content/index.ts`.

Walk (8 steps): `you-are-here` concept (the prompt says where you are; `~` is home); `hidden` command `ls -a` (dot files); `long` command `ls -l ~/shop` (the seven columns); `both` command `ls -la ~/shop` (`.` and `..`); `up-one` predict `cd ~/shop/data` / `cd ..` / `pwd` (ask where it ends: `/home/dev`, `~/shop`, `~/shop/data`; answer 1; stdout `/home/dev/shop\n`); `back` command `cd /var/log` / `cd -` (prints `/home/dev`); `case` watch-out `cd Shop` (`bash: cd: Shop: No such file or directory`: names are case-sensitive); `human` pattern `ls -lh ~/shop/data` (sizes in K). Tasks: `hidden-in-shop` (output, `ls -a ~/shop`, starter `ls ~/shop`), `customers-size` (output, `ls -l ~/shop/data/customers.csv`, starter `ls ~/shop/data`), `relative-cd` (folder, `cd shop/data`, starter `cd shop`), `largest-first` (output, `ls -S ~/shop/data`, starter `ls ~/shop/data`).
- [ ] Steps: the content test (already generic) fails for the missing lesson → write → `pnpm test:content` passes → commit `feat(linux): lesson 2, ls, cd and pwd`.

### Task 8: Lesson 3, mkdir, touch

**Files:** Create `content/linux/mkdir-touch/lesson.ts`; modify `content/index.ts`.

Walk (8): `making` concept; `new-folder` command `mkdir ~/shop/reports` / `ls -l ~/shop`; `empty-file` command `touch ~/shop/reports/november.md` / `ls -l ~/shop/reports` (size 0); `missing-parents` predict `mkdir ~/shop/archive/2026/11` (exit 1; ask what happens: "all three folders are made", "only 11 is made", "it fails: archive isn't there"; answer 2); `whole-path` command `mkdir -p ~/shop/archive/2026/11` / `ls -R ~/shop/archive`; `touch-existing` command `touch ~/shop/README.md` / `ls -l ~/shop/README.md` (Nov  1 10:00, size unchanged); `not-yours` watch-out `mkdir /opt/shop` (Permission denied + note); `again` pattern `mkdir -p ~/shop/reports` / `mkdir ~/shop/reports` (the second fails: File exists). Tasks: `backups-folder` (files `~/shop/backups`, `mkdir ~/shop/backups`, starter `ls ~/shop`), `notes-file` (files `~/shop/notes.txt`, `touch ~/shop/notes.txt`, starter `ls ~/shop`), `exports-path` (files `~/shop/exports/2026/q4`, `mkdir -p ~/shop/exports/2026/q4`, starter `mkdir ~/shop/exports/2026/q4`), `fresh-readme` (files `~/shop/README.md`, `touch ~/shop/README.md`, starter `ls -l ~/shop/README.md`).
- [ ] Steps as Task 7; commit `feat(linux): lesson 3, mkdir and touch`.

### Task 9: Lesson 4, cp, mv, rm

**Files:** Create `content/linux/cp-mv-rm/lesson.ts`; modify `content/index.ts`.

Walk (8): `three-verbs` concept; `copy` command `cp ~/shop/data/orders.csv ~/orders-backup.csv` / `ls -l ~`; `move` command `mv ~/orders-backup.csv ~/shop/` / `ls ~/shop`; `rename` command `mv ~/shop/README.md ~/shop/ABOUT.md` / `ls ~/shop`; `folder-copy` predict `cp ~/shop/data ~/data-copy` (exit 1; ask: "copies the folder", "copies its files only", "refuses without -r"; answer 2); `with-r` command `cp -r ~/shop/data ~/data-copy` / `ls ~/data-copy`; `no-undo` watch-out `rm ~/shop/data/orders.csv` / `ls ~/shop/data` (gone, no recycle bin); `remove-folder` pattern `rm ~/shop/scripts` / `rm -r ~/shop/scripts` (the first: Is a directory). Tasks: `copy-products` (files `~/shop/data/products-old.csv`, `cp ~/shop/data/products.csv ~/shop/data/products-old.csv`, starter `ls ~/shop/data`), `rename-script` (files `~/shop/scripts/backup.sh`, `~/shop/scripts/nightly-backup.sh`, `mv ~/shop/scripts/backup.sh ~/shop/scripts/nightly-backup.sh`, starter `ls ~/shop/scripts`), `snapshot-data` (files `~/shop/data-copy/orders.csv`, `cp -r ~/shop/data ~/shop/data-copy`, starter `cp ~/shop/data ~/shop/data-copy`), `delete-readme` (files `~/shop/README.md`, `rm ~/shop/README.md`, starter `ls ~/shop`).
- [ ] Steps as Task 7; commit `feat(linux): lesson 4, cp, mv and rm`.

### Task 10: Lesson 5, cat, less, head, tail

**Files:** Create `content/linux/reading-files/lesson.ts`; modify `content/index.ts`.

Walk (8): `big-files` concept (the access log has 48 lines); `whole` command `cat ~/shop/data/products.csv`; `first-ten` command `head ~/shop/data/orders.csv`; `first-three` command `head -n 3 ~/shop/data/customers.csv`; `last-errors` predict `tail -n 2 /var/log/shop/error.log` (ask: "the first two errors", "the last two errors", "the whole log"; answer 1); `page` command `less /var/log/shop/access.log` (the pager's first page); `too-much` watch-out `cat /var/log/shop/access.log` (48 lines flood past: use less, head or tail); `follow` pattern `tail -f /var/log/shop/access.log` (the last 10, then 3 new requests and the note). Tasks: `five-customers` (output, `head -n 5 ~/shop/data/customers.csv`, starter `head ~/shop/data/customers.csv`), `last-requests` (output, `tail -n 3 /var/log/shop/access.log`, starter `tail /var/log/shop/access.log`), `skip-header` (output, `tail -n +2 ~/shop/data/orders.csv`, starter `cat ~/shop/data/orders.csv`), `read-readme` (output, `cat ~/shop/README.md`, starter `head -n 1 ~/shop/README.md`).
- [ ] Steps as Task 7; commit `feat(linux): lesson 5, cat, less, head and tail`.

### Task 11: Smoke checks

**Files:** Modify `apps/web/e2e/lesson_smoke.py`: `linux_subject` → "5 open now" and "5 of 20 open"; add `linux_module1`: lesson 2's `case` step shows the error; lesson 3's `whole-path` step's file view marks the new folders; lesson 4's `no-undo` step shows `orders.csv` as gone; lesson 5's `page` step shows the pager's first page; on `/linux/reading-files` typing `less /var/log/shop/access.log` opens the pager, Space pages, `q` closes, and `head -n 5 ~/shop/data/customers.csv` solves task 1.
- [ ] Run against the dev server — Expected: `ok` lines; commit `test(web): smoke-check Linux lessons 2–5`.

## Closing checks

- `timeout 590 pnpm vitest run`, `pnpm -w run lint`, `pnpm typecheck`, `(cd apps/web && npx next build)` — all pass.
- Smoke: `linux_subject linux_walkthrough linux_tasks linux_module1 api_subject sql_subject` — all `ok`.
