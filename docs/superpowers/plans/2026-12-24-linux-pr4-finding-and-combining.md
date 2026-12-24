# Linux PR 4: Finding and combining (lessons 9–11) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open lessons 9–11 of the Linux subject — grep, find, and pipes and redirection — with the commands they need (grep, find, wc, sort, uniq, cut, tr, tee), bash's glob expansion and `/dev/null`.

**Architecture:** Globs expand in `Shell.expand` from the word's unquoted parts, through one `fnmatch` that find's `-name` reuses. grep compiles GNU's basic and extended regular expressions into JavaScript ones and, in a terminal, marks its matches as a fourth chunk kind that counts as stdout (Ubuntu's `.bashrc` aliases `grep --color=auto`). find parses its expression into a tree and walks preorder (postorder with `-delete`), running `-exec` through the shell's own command lookup. `/dev/null` is a device node that swallows writes and reads empty.

**Tech Stack:** TypeScript 5.9, Zod 4, Vitest 5, Next.js 16, React 19, Python Playwright.

**Spec:** `docs/superpowers/specs/2026-12-24-linux-design.md`; HLD rows for lessons 9–11 (grep: "matches light up; -i ignores case, -r searches folders, -v shows the lines that don't match"; find: "by name, size or age, then runs a command on each match with -exec"; pipes: "| … > writes a file, >> adds to it, 2> catches the errors").

## Global Constraints

- PR 1–3 constraints hold (machine, NOW, C.UTF-8 byte order, umasks, 80 columns, out/err/note, GNU coreutils 9.4 / grep 3.11 / findutils 4.9 / bash 5.2 wording, captured from the real tools on a copy of the machine's own files).
- Messages: `grep: nope: No such file or directory`, `grep: shop: Is a directory`, `grep: Unmatched ( or \(`, `grep: Invalid regular expression`, grep's usage pair, exit 0/1/2; find's `find: ‘nope’: No such file or directory` and `find: ‘/root’: Permission denied` (curly quotes), `find: unknown predicate `-nme'`, `find: missing argument to `-name'`, `find: Unknown argument to -type: q`, `find: paths must precede expression: `orders.csv'` + `find: possible unquoted pattern after predicate `-name'?`; `sort: cannot read: nope: No such file or directory` (exit 2); `cut: you must specify a list of bytes, characters, or fields`, `cut: fields are numbered from 1`; `tr: missing operand`.
- wc's widths: one count of one input → no padding; otherwise the digits of the regular files' total size, at least 7 when any input isn't a regular file (a pipe, a folder). `uniq -c` pads counts to 7. `sort` breaks ties by the whole line, bytewise, and `-r` turns that round too.
- Globs: `*`, `?`, `[...]` (with `!`/`^` and `[:class:]`) in unquoted text; results sorted bytewise; a name starting with `.` matches only a pattern starting with `.`, and `.`/`..` never (bash 5.2's globskipdots); no match leaves the word as typed.
- Walk order is by name (GNU's readdir order can't be reproduced); this already applies to ls -R, cp -r, rm -r and chown -R.
- Lessons: walks of 6–12 steps with a predict and a watch-out, 3–5 tasks, solution passes after its starter, no walk step passes a task, a root shell doesn't pass a files task, relative `~/shop/data` answers pass output tasks.

## Review Focus

1. Quoting decides globbing: `'*.csv'`, `"*.csv"` and `\*.csv` reach the command as typed; `*.csv` in a folder with CSVs becomes their names, so `find . -name *.csv` there fails with GNU's two lines. (Tasks 1, 4)
2. BRE versus ERE: `(`, `|`, `+`, `?`, `{` are literal in grep's default syntax and special with `-E` (and `\|`, `\+` are GNU's BRE extensions); a bad pattern exits 2 with GNU's message, never a JavaScript one. (Task 3)
3. `-size` rounds up to the unit, so `find ~/shop -size -1k` finds nothing; `-mtime` counts whole days back from the machine's clock. (Task 4)
4. A redirect empties its file before the command reads it: `sort f > f` leaves `f` empty; `2>/dev/null` hides only errors; `2>&1` after `>` sends both to the file. (Tasks 2, 5)
5. Highlighting never changes output: matches are marked only in a terminal, and `grep … | wc -l`, `> file` and the checker see plain text. (Tasks 3, 6)

---

### Task 1: Globs

**Files:** Create `packages/shell/src/glob.ts` (+ test); modify `shell.ts` (`expand`), `parse.ts` only if needed.

**Interfaces:** `fnmatch(pattern, name, { period: boolean; pathname: boolean; fold?: boolean }): boolean`; `globPattern(parts): string | null` (the word as a pattern with quoted characters escaped, or null when no unquoted glob character); `Shell.expand` returns the sorted matches of a pattern word, walking it folder by folder, or the word as typed.
- [ ] Steps: tests from the captured bash runs (Global Constraints) → FAIL → implement → PASS → commit `feat(shell): bash's globs`.

### Task 2: /dev/null

**Files:** Modify `fs.ts` (`Node.device?: "null"`; writes swallowed, reads empty), `machine.ts` (`/dev/null`, 0o666, Nov 1 09:00), `commands/ls.ts` (`crw-rw-rw- 1 root root 1, 3 … /dev/null`), `fs.modeString` (`c`).
- [ ] Steps: tests (`echo hi > /dev/null` prints nothing and leaves it empty; `cat /dev/null | wc -c` → `0`; `ls -l /dev/null`; `ls /root 2>/dev/null` prints nothing) → FAIL → implement → PASS → commit `feat(shell): /dev/null`.

### Task 3: grep

**Files:** Create `packages/shell/src/regex.ts` (+ test), `packages/shell/src/commands/grep.ts` (+ test); modify `args.ts` (`OptionSpec.repeat?: string[]`, repeated values joined by `\n`), `shell.ts` + `commands/types.ts` (`CommandContext.mark(text)`, Chunk stream `"match"` counted in stdout), `machine.ts` (grep 186000, `.bashrc` gains `alias grep='grep --color=auto'`).

**Interfaces:** `compileGrep(patterns, { extended, fixed, ignoreCase, word, line }): RegExp | string` (a string is GNU's message); grep flags `i v n c l L r R w x E F o h H q s`, values `e`; default file `.` with `-r` (names printed without `./`), else standard input.
- [ ] Steps: regex tests (Review Focus 2) and grep tests from the captured outputs → FAIL → implement → PASS → commit `feat(shell): grep, with GNU's regular expressions`.

### Task 4: find

**Files:** Create `packages/shell/src/commands/find.ts` (+ test); modify `shell.ts` (`runArgv(argv, ctx): number`, public), `machine.ts` (find 204264).

**Interfaces:** paths, then an expression of `-name -iname -path -type -size -mtime -mmin -newer -user -group -empty -maxdepth -mindepth`, `! -not -a -and -o -or ( )`, actions `-print -exec … ; -exec … {} + -delete`; `-print` when no action; errors as in Global Constraints; exit 1 after any error.
- [ ] Steps: tests from the captured runs, Review Focus 1 and 3 → FAIL → implement → PASS → commit `feat(shell): find`.

### Task 5: wc, sort, uniq, cut, tr, tee

**Files:** Create `packages/shell/src/commands/text.ts` (+ test); modify `machine.ts` (wc, sort, uniq, cut, tr, tee sizes).

**Interfaces:** `wc [-lwcm]`; `sort [-nrufb] [-t c] [-k F[,F][opts]]`; `uniq [-cdu]`; `cut -d c -f LIST | -c LIST | -b LIST [-s]`; `tr [-ds] SET1 [SET2]` (ranges, `[:upper:]` and friends); `tee [-a] FILE…`.
- [ ] Steps: tests from the captured outputs (top IPs, status counts, categories, widths, tie order, Review Focus 4's `sort f > f`) → FAIL → implement → PASS → commit `feat(shell): wc, sort, uniq, cut, tr and tee`.

### Task 6: Matches light up in the terminal

**Files:** Modify `apps/web/ui/shell/Terminal.tsx`, `shell.css`, `Terminal.test.tsx`.

**Interfaces:** `.t-match` spans styled as a highlight in both the live terminal and walkthrough transcripts.
- [ ] Steps: test (a grep entry renders its matches in `.t-match`, and its text equals stdout) → FAIL → implement → PASS → commit `feat(web): grep's matches light up`.

### Task 7: Lesson 9, grep

Walk (8): `needle` concept; `match` `grep ERROR /var/log/shop/error.log`; `ignore-case` `grep -i error …`; `count` `grep -c POST /var/log/shop/access.log`; `invert` predict `grep -v ERROR /var/log/shop/error.log` (how many lines? options 1, 3, 4; answer 0); `recursive` `grep -ri payment ~/shop`; `quote-spaces` watch-out `grep payment provider /var/log/shop/error.log`; `either` pattern `grep -E 'POST|500' /var/log/shop/access.log`. Tasks: `count-payment` (output, `grep -c payment /var/log/shop/error.log`), `which-file` (output, `grep -rl shop-api ~/shop`), `warn-lines` (output, `grep -n WARN /var/log/shop/error.log`), `not-found` (output, `grep -w 404 /var/log/shop/access.log`).
- [ ] Steps: content check fails → write and register → mutation check → commit `feat(linux): lesson 9, grep`.

### Task 8: Lesson 10, find

Walk (8): `walk-the-tree` concept; `by-name` `find ~/shop -name '*.csv'`; `by-type` `find ~/shop -type d`; `by-size` `find ~/shop -type f -size +1k`; `rounding` predict `find ~/shop -size -1k` (options "Nothing", ".env, README.md and backup.sh", "Every file"; answer 0); `by-age` `find ~/shop -type f -mtime -1`; `unquoted` watch-out `cd ~/shop/data && find . -name *.csv`; `exec` pattern `find ~/shop -name '*.csv' -exec wc -l {} +`. Tasks: `shell-scripts` (output, `find ~ -name '*.sh'`), `top-files` (output, `find ~/shop -maxdepth 1 -type f`), `old-files` (output, `find ~/shop -type f -mtime +7`), `www-files` (output, `find /var/log -user www-data`).
- [ ] Steps as Task 7; commit `feat(linux): lesson 10, find`.

### Task 9: Lesson 11, pipes and redirection

Walk (9): `streams` concept; `count-posts` `grep POST /var/log/shop/access.log | wc -l`; `top-ips` `cut -d' ' -f1 /var/log/shop/access.log | sort | uniq -c | sort -rn`; `write` `ls ~/shop > ~/listing.txt` / `cat ~/listing.txt`; `append` `date`-free: `echo "checked" >> ~/listing.txt` / `cat ~/listing.txt`; `errors` predict `ls ~/shop /nope 2> ~/errors.txt` (what reaches the screen? options "The listing of ~/shop", "The error", "Both"; answer 0); `discard` `find / -name '*.log' 2>/dev/null`; `same-file` watch-out `sort ~/shop/data/products.csv > ~/shop/data/products.csv` / `wc -c ~/shop/data/products.csv`; `tee` pattern `echo "127.0.0.1 shop.local" | sudo tee -a /etc/hosts`. Tasks: `cancelled` (output, `grep cancelled ~/shop/data/orders.csv | wc -l`), `categories` (files `~/categories.txt`, `cut -d, -f3 ~/shop/data/products.csv | tail -n +2 | sort -u > ~/categories.txt`), `top-statuses` (output, `cut -d' ' -f9 /var/log/shop/access.log | sort | uniq -c | sort -rn | head -n 3`), `errors-only` (files `~/errors.txt`, `ls ~/shop /nope 2> ~/errors.txt`).
- [ ] Steps as Task 7; commit `feat(linux): lesson 11, pipes and redirection`.

### Task 10: Smoke checks

`linux_subject` → "11 open now" / "11 of 20 open"; `linux_module3`: lesson 9's `match` step shows highlighted `ERROR`s; lesson 10's `unquoted` step shows find's two lines; lesson 11's `top-ips` step prints `13 192.0.2.15` first; on `/linux/pipes` task 1 is solved by `grep -c cancelled ~/shop/data/orders.csv`.
- [ ] Run → commit `test(web): smoke-check Linux lessons 9–11`.

## Closing checks

- `timeout 590 pnpm vitest run`, `pnpm -w run lint`, `pnpm typecheck`, `(cd apps/web && npx next build)` — all pass.
- Smoke: `linux_subject linux_walkthrough linux_tasks linux_module1 linux_module2 linux_module3 api_subject sql_subject` — all `ok`.
