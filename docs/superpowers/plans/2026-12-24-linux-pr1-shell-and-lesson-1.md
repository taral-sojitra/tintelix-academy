# Linux PR 1: practice shell and lesson 1 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open the Linux subject: a simulated practice shell with a real permission model, a terminal with a live file view and a breakdown card, a guided walkthrough, tasks checked against the solution's machine, the 20-lesson listing and lesson 1, "File system hierarchy".

**Architecture:** `packages/shell` is pure TypeScript (file system, users, tokenizer, argument parser, commands, tree view, step runner, checker) shared by Node tests and the page. The page owns a `Shell` per walkthrough step and per task; the UI mirrors the APIs pages (walkthrough with panels, task grid) and reuses their generic parts (`Md`, `StepPredict`, the task list, the cheatsheet layout).

**Tech Stack:** TypeScript 5.9, Zod 4, Vitest 5 (jsdom for UI), Next.js 16, React 19, Python Playwright for the smoke check.

**Spec:** `docs/superpowers/specs/2026-12-24-linux-design.md`

## Global Constraints

- No new runtime dependencies.
- Lesson ids are `linux-<slug>`, `home: "linux"`, pages at `/linux/<slug>`.
- The machine: host `shop-server`; user `dev` (uid 1000; groups `dev` 1000, `adm` 4, `sudo` 27); home `/home/dev`; prompt `dev@shop-server:~$ ` (`#` for root); clock `NOW = 1793527200` (2026-11-01 10:00:00 UTC), shown in UTC; sorting bytewise, as Ubuntu's `C.UTF-8`; umask `0002` for `dev`, `0022` for root; an 80-column terminal.
- Output follows GNU coreutils 9.4 and interactive bash 5.2 for the same files (padding written as spaces where GNU uses tabs; it looks the same). Errors use the real wording (`ls: cannot access '/log': No such file or directory`, `bash: cd: /root: Permission denied`, `bash: vim: command not found`).
- Output has three streams: `out`, `err` and `note`. Notes explain (why permission was denied, which commands exist); pipes, redirects and checks ignore them.
- Hook titles ≤ 40 characters, step titles ≤ 60; walks have 6 to 12 steps, a predict step and a watch-out step; 3 to 5 tasks; a task's starter and solution are one command line each.
- Copy: short plain sentences; say what happened and what to do.
- Commits end with the two trailers: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01LhwvoaiBT4Xx86Red1iev1`.

## Review Focus

1. An empty line, or one of only spaces and tabs, just shows a new prompt: no error, and `$?` keeps its value. (Task 5)
2. Paths with `.`, `..`, doubled or trailing slashes resolve as bash does: `cd /var//log/` lands in `/var/log`, and `cd ..` at `/` stays at `/`. (Tasks 1, 5)
3. A file name with a space or a quote, made with `echo hi > "my file"`, is listed with GNU's quoting in the terminal (`'my file'`, and a space before unquoted names), and plainly when piped. (Task 6)
4. Text pasted with Windows line endings or several lines at once runs line by line, with `\r` dropped. (Tasks 5, 10)
5. An unterminated quote or a dangling operator (`echo "hi`, `| ls`, `ls &&`) is a bash-style syntax error with exit status 2; nothing runs and the terminal stays usable. (Task 3)

---

### Task 1: The file system and its permission checks

**Files:**
- Create: `packages/shell/package.json` (`@tintelix/shell`, exports `"."`, deps `@tintelix/sql`), `packages/shell/src/index.ts`, `packages/shell/src/fs.ts`, `packages/shell/src/users.ts`, `packages/shell/src/fs.test.ts`
- Modify: root `package.json` `test:content` (add `packages/shell`), `apps/web/package.json` (dep `@tintelix/shell`), `apps/web/next.config.ts` (`transpilePackages` += `@tintelix/shell`), `content/package.json` (dep `@tintelix/shell`); run `pnpm install`.

**Interfaces:**
- Produces:
  - `type Kind = "file" | "dir" | "link"`; `interface Node { kind; mode: number /* permission bits, 0o777 */; uid: number; gid: number; mtime: number; content?: string; size?: number /* shown size, for program files */; children?: Map<string, Node>; target?: string }`.
  - `interface Who { uid: number; gids: number[] }`; `type Need = "read" | "write" | "search"`.
  - `type FsError = { code: "ENOENT" | "ENOTDIR" | "EACCES" | "EISDIR" | "EEXIST"; path: string; denial?: { path: string; need: Need | "create"; node: Node } }`.
  - `type Change = { path: string; what: "created" | "modified" }` (more kinds arrive with their commands).
  - `class FileSystem` with `static empty(): FileSystem` (just `/`, root-owned 0o755), `normalize(cwd: string, path: string): string` (lexical: `.`, `..`, `//`, trailing `/`; `..` at `/` stays `/`), `lstat(abs: string): Node | undefined` (no checks, no following), `lookup(abs: string, who: Who, follow = true): { ok: true; node: Node; real: string } | { ok: false; error: FsError }` (needs `search` on every directory passed through; follows symlinks up to 40 hops), `can(node, who, need: "read" | "write" | "exec"): boolean` (root always; owner bits, else group bits if any gid matches, else other bits), `list(abs, who)` (needs `read` on the directory), `read(abs, who)` (needs `read`; `EISDIR` for a directory), `write(abs, text, who, now, { append, umask })` (an existing file needs `write`; a new one needs `write` and `search` on the parent and gets `0o666 & ~umask`, the writer's uid and primary gid), `add(abs, node)` (seed-only, no checks), `size(node)` (`size ?? utf8 length` for files, 4096 for directories, target length for links), `changes: Change[]`.
  - `users.ts`: `accounts(fs: FileSystem): { name(uid): string; group(gid): string; uid(name): number | undefined; who(name): Who | undefined }`, parsed from `/etc/passwd` and `/etc/group` (a user's gids are its primary gid plus every group listing it).
  - `explainDenial(denial, who: Who, acc): string`: `"{path} is {mode string} {owner} {group}: {reading|listing|entering|changing|adding files to} it needs {who can}, and you are {user}."`, where *who can* lists `root`, then the owner if not root and the owner bit is set, then `group {g}` if the group bit is set, joined as `a`, `a or b`, `a, b or c`.
  - `modeString(node): string` (`drwxr-xr-x`, `-rw-r-----`, `lrwxrwxrwx`).

- [ ] **Step 1: Write the failing tests** (`fs.test.ts`), on a small hand-built tree (`/`, `/etc/shadow` 0o640 root:shadow(42), `/root` 0o700 root, `/home/dev` 0o750 dev:dev, `/bin` → `usr/bin`, `/etc/passwd` and `/etc/group` with root, dev and shadow):
  - `normalize("/home/dev", "../..//var/./log/")` = `/var/log`; `normalize("/", "..")` = `/`; `normalize("/home/dev", "~")` is not expanded here (tilde is the tokenizer's job) = `/home/dev/~`.
  - `read("/etc/shadow", dev)` → `EACCES`, and `explainDenial` = `"/etc/shadow is -rw-r----- root shadow: reading it needs root or group shadow, and you are dev."`; as root it reads.
  - `list("/root", dev)` → `EACCES`, explained as `"/root is drwx------ root root: listing it needs root, and you are dev."`; `lookup("/root/x", dev)` → `EACCES` with need `search` ("entering it needs root").
  - `lookup("/bin", dev)` follows to `/usr/bin` (`real` = `/usr/bin`); `lookup("/bin", dev, false).node.kind` = `"link"`.
  - `write("/home/dev/note.txt", "hi\n", dev, NOW, { umask: 0o002 })` creates mode `0o664`, uid 1000, gid 1000, `changes` = `[{ path: "/home/dev/note.txt", what: "created" }]`; appending adds `modified`; writing into `/etc` as dev → `EACCES` need `create`, explained `"/etc is drwxr-xr-x root root: adding files to it needs root, and you are dev."`.
  - `read("/etc", root)` → `EISDIR`; `read("/nope", dev)` → `ENOENT`; `read("/etc/shadow/x", root)` → `ENOTDIR`.
  - `accounts(fs).who("dev")` = `{ uid: 1000, gids: [1000, 42] }` when `/etc/group` lists dev in shadow; `name(65534)` falls back to the number as text when unknown.
- [ ] **Step 2: Run** `pnpm vitest run packages/shell` — Expected: FAIL (module not found).
- [ ] **Step 3: Write** the package files, `fs.ts` and `users.ts`, and the workspace wiring.
- [ ] **Step 4: Run** `pnpm vitest run packages/shell && pnpm typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(shell): an in-memory file system with real permission checks`.

### Task 2: GNU output formats

**Files:**
- Create: `packages/shell/src/format.ts`, `packages/shell/src/format.test.ts`

**Interfaces:**
- Produces: `lsDate(mtime: number, now: number): string` (`"Oct 28 14:05"` when within the last 15778476 seconds and not in the future, else `"Apr 12  2026"`; month names in English; day right-aligned in 2); `humanSize(bytes: number): string` (GNU `-h`: below 1024 as is; else one decimal rounded **up** below 10 units, whole units rounded up from 10; units K, M, G); `columns(names: string[], width = 80): string` (GNU's `-C` layout, column-major, gaps of 2, the most columns whose line is shorter than `width`; no trailing spaces; ends with `\n` unless empty); `quoteName(name: string): string` (GNU shell-escape: plain when only `[A-Za-z0-9._@%+=:,/-]`; `'…'`; `"…"` when it contains `'`), `needsQuote(name): boolean`.

- [ ] **Step 1: Write the failing tests** with values taken from GNU coreutils 9.4:
  - `columns(["bin","boot","dev","etc","home","lib","media","mnt","opt","proc","root","run","sbin","srv","sys","tmp","usr","var"])` = `"bin   dev  home  media  opt   root  sbin  sys  usr\nboot  etc  lib   mnt    proc  run   srv   tmp  var\n"`.
  - the 48 `/etc` names used in the experiment (adduser.conf … timezone) lay out in 5 columns of 10 rows, first line `"adduser.conf     fstab       localtime      pam.d        ssh"`, last line `"environment      locale.gen  os-release     skel"`.
  - names of 38 and 39 characters share one line (79 wide); 39 and 39 go on two lines.
  - `lsDate(NOW - 4*86400 + 4*3600 + 300, NOW)` = `"Oct 28 14:05"`; `lsDate(Date.UTC(2026,3,12,11)/1000, NOW)` = `"Apr 12  2026"`; `lsDate(Date.UTC(2025,2,2,8)/1000, NOW)` = `"Mar  2  2025"`; a time 1 second in the future shows the year.
  - `humanSize(812)` = `"812"`, `humanSize(1543)` = `"1.6K"`, `humanSize(5021)` = `"5.0K"`, `humanSize(4096)` = `"4.0K"`, `humanSize(12390)` = `"13K"`, `humanSize(3 * 1048576)` = `"3.0M"`.
  - `quoteName("my file")` = `"'my file'"`, `quoteName("it's")` = `"\"it's\""`, `quoteName("notes.txt")` = `"notes.txt"`.
- [ ] **Step 2: Run** `pnpm vitest run packages/shell/src/format.test.ts` — Expected: FAIL.
- [ ] **Step 3: Write** `format.ts`. The column search, as GNU's `calculate_columns`: for each candidate count `c` from 1 to `ceil(n)`, `rows = ceil(n / c)`, the name at index `i` sits in column `floor(i / rows)`, a column is its longest name plus 2 except the last, and `c` fits while the summed width stays below `width`; take the largest that fits.
- [ ] **Step 4: Run** the test — Expected: PASS.
- [ ] **Step 5: Commit** `feat(shell): GNU's ls formats: columns, dates, sizes and quoting`.

### Task 3: The tokenizer and command-line parser

**Files:**
- Create: `packages/shell/src/parse.ts`, `packages/shell/src/parse.test.ts`

**Interfaces:**
- Produces:
  - `type WordPart = { kind: "text"; text: string; quoted: boolean } | { kind: "var"; name: string; quoted: boolean } | { kind: "tilde" }`; `interface Word { raw: string; parts: WordPart[] }`.
  - `type RedirectOp = ">" | ">>" | "<" | "2>" | "2>>" | "2>&1"`; `interface Redirect { op: RedirectOp; target?: Word }`.
  - `interface Simple { words: Word[]; redirects: Redirect[]; start: number; end: number }` (character offsets for the breakdown).
  - `interface Item { pipeline: Simple[]; then?: "&&" | "||" | ";" }`.
  - `parseLine(line: string): { ok: true; items: Item[] } | { ok: false; message: string }`.
- Rules: blanks are spaces and tabs; `'…'` is literal; `"…"` allows `$VAR`, `${VAR}`, `$?` and `\"`, `\\`, `\$`; an unquoted `\` escapes the next character; `~` at the start of an unquoted word (alone or before `/`) is a tilde part; `#` at the start of a word starts a comment; `$?` is the variable named `?`; an empty line or a comment gives `items: []`.
- Syntax errors (bash's words): `` bash: syntax error near unexpected token `|' `` for a pipe or `&&`/`||`/`;` with nothing before it; `` bash: syntax error near unexpected token `newline' `` for a redirect with no target or a trailing `|`, `&&` or `||`; `` bash: unexpected EOF while looking for matching `"' `` (and `'`) for an open quote. A trailing `;` is allowed.

- [ ] **Step 1: Write the failing tests:** `ls -la /var/log` → one item, one simple command, words `ls`, `-la`, `/var/log`; `echo "a  b" 'c $HOME' $HOME` → parts keep the quoted spaces, the single-quoted `$HOME` is text, the last is a var; `cat x | grep y > out 2>&1; pwd && ls || echo no` → items joined by `;`, `&&`, `||`, the first a two-command pipeline with redirects `>` (target `out`) and `2>&1`; `cd ~/shop` → tilde then text `/shop`; `echo a\ b` → one word `a b`; `   ` and `# note` → `items: []`; Review Focus 5: `echo "hi`, `| ls`, `ls &&`, `ls >` each give the bash message above, and `ls;` parses.
- [ ] **Step 2: Run** `pnpm vitest run packages/shell/src/parse.test.ts` — Expected: FAIL.
- [ ] **Step 3: Write** `parse.ts`.
- [ ] **Step 4: Run** the test — Expected: PASS.
- [ ] **Step 5: Commit** `feat(shell): a tokenizer and parser for command lines`.

### Task 4: Option specs and labelled parts

**Files:**
- Create: `packages/shell/src/args.ts`, `packages/shell/src/args.test.ts`

**Interfaces:**
- Produces:
  - `interface OptionSpec { flags?: Record<string, string> /* letter → what it does */; long?: Record<string, string> /* "all" → "a" */; operand?: { label: string; note?: (word: string, ctx: NoteContext) => string }; max?: number }`.
  - `interface Part { text: string; role: "command" | "option" | "operand" | "operator" | "redirect" | "unknown"; label: string; note: string }`.
  - `parseArgs(name: string, spec: OptionSpec, words: string[]): { ok: true; flags: Set<string>; operands: string[] } | { ok: false; message: string }` (combined letters `-la`; `--` ends options; a lone `-` is an operand; unknown letter → `"{name}: invalid option -- '{c}'"`; unknown long → `"{name}: unrecognized option '--{x}'"`; too many operands is the command's own error).
  - `labelArgs(name: string, summary: string, spec: OptionSpec, words: string[], ctx: NoteContext): Part[]` (the command word first, role `command`, note = summary; each option word one part listing each letter's meaning joined by "; ", an unknown letter's note `"not an option of {name}"`; each operand labelled by the spec).
  - `interface NoteContext { cwd: string; home: string }`; `pathNote(word, ctx): string`: `"/" → "the root: the top of the tree"`, absolute `"an absolute path: it starts at /"`, `~` `"your home folder, {home}"`, `..` `"the folder above this one"`, `.` `"this folder"`, otherwise `"a relative path: it starts in {cwd}"`.

- [ ] **Step 1: Write the failing tests:** `parseArgs("ls", lsSpec, ["-la", "/var"])` gives flags `l`,`a` and operand `/var`; `["--all"]` with `long: { all: "a" }` gives `a`; `["-z"]` → `"ls: invalid option -- 'z'"`; `["--", "-a"]` gives operand `-a`; `labelArgs` for `ls -la /var` = `[{text:"ls",role:"command",…}, {text:"-la",role:"option",note:"-l long format …; -a include hidden …"}, {text:"/var",role:"operand",label:"folder",note:"an absolute path: it starts at /"}]`.
- [ ] **Step 2: Run** `pnpm vitest run packages/shell/src/args.test.ts` — Expected: FAIL.
- [ ] **Step 3: Write** `args.ts`.
- [ ] **Step 4: Run** the test — Expected: PASS.
- [ ] **Step 5: Commit** `feat(shell): option specs that parse arguments and label them`.

### Task 5: The machine, the shell and its first commands

**Files:**
- Create: `packages/shell/src/machine.ts`, `packages/shell/src/shell.ts`, `packages/shell/src/commands/index.ts`, `packages/shell/src/commands/basic.ts` (`pwd`, `cd`, `echo`, `cat`, `whoami`, `hostname`, `which`, `help`, `clear`), `packages/shell/src/shell.test.ts`, `packages/shell/src/machine.test.ts`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces:
  - `NOW = 1793527200`; `createShell(options?: { user?: string; cwd?: string }): Shell`.
  - `interface Chunk { stream: "out" | "err" | "note"; text: string }`; `interface RunResult { line: string; prompt: string; chunks: Chunk[]; stdout: string; stderr: string; exit: number; cwd: string; clear: boolean }`.
  - `class Shell { fs; user: string; cwd: string; host: string; env: Map<string,string>; status: number; now: number; who(): Who; prompt(): string; home(): string; run(line: string): RunResult; runAll(text: string): RunResult[] /* split on \n, drop \r, skip nothing: each line runs, empty ones too */ }`.
  - `interface Command { name: string; summary: string; spec: OptionSpec; builtin?: boolean; run(ctx: CommandContext, flags: Set<string>, operands: string[]): number }`; `interface CommandContext { shell: Shell; stdin: string | null; out(text: string): void; err(text: string): void; note(text: string): void; tty: boolean }`; `COMMANDS: Map<string, Command>`.
  - `explainLine(shell: Shell, line: string): Part[]` (parts of every simple command in order, with `|` as an operator part "pipe: the output on the left becomes the input on the right", `&&` "run the next command only if this one worked", `||` "…only if this one failed", `;` "then run the next command", and each redirect as a `redirect` part: `>` "write the output to this file, replacing what's there", `>>` "add the output to the end of this file", `<` "read the input from this file", `2>` "write the errors to this file", `2>&1` "send the errors where the output goes").
- The machine (`machine.ts`, `seedMachine(fs: FileSystem): void`): directories `/` (`bin` → `usr/bin`, `lib` → `usr/lib`, `sbin` → `usr/sbin` symlinks; `boot dev etc home media mnt opt proc root run srv sys tmp usr var`), `/tmp` 0o1777 shown `drwxrwxrwt` (mode bits 0o1777 supported by `modeString`), `/root` 0o700, `/home/dev` 0o750 dev:dev with `.bashrc`, `.profile` and `shop/` (`README.md`, `.env` 0o644, `data/customers.csv`, `data/products.csv`, `data/orders.csv` from `shopData()` as CSV with a header row matching the SQL column names, `scripts/backup.sh` 0o644); `/etc` with `hostname` (`shop-server\n`), `hosts`, `os-release` (Ubuntu 24.04.1 LTS), `passwd` (root 0, www-data 33, postgres 115, dev 1000, nobody 65534), `group` (root 0, adm 4: dev, sudo 27: dev, www-data 33, shadow 42, postgres 116, dev 1000, nogroup 65534), `shadow` 0o640 root:shadow; `/var/log/shop` 0o750 www-data:adm with `access.log` and `error.log` 0o640 www-data:adm (access lines in the combined log format for the shop API's endpoints, 2026-11-01 09:00–09:59 UTC); `/usr/bin` holding a 0o755 root file for every non-builtin command (`cat clear echo hostname ls pwd which whoami`) with realistic `size`s. Every seeded time is fixed and earlier than `NOW`.
- Behaviour: builtins are `cd`, `echo`, `pwd`, `help`; other names are looked up as executable files in `PATH` (`/usr/local/bin:/usr/bin:/bin`) or as a path containing `/`, and run by their basename; not found → `bash: {name}: command not found` (exit 127) and a note `This practice shell has: cat cd clear echo help hostname ls pwd which whoami`; a found file that isn't a known command → `bash: {path}: cannot execute: this practice shell can't run it` (exit 126). Expansion: tilde → home, `$VAR` from env (`HOME`, `USER`, `PATH`, `PWD`, `OLDPWD`, `SHELL`, `HOSTNAME`), `$?` → last status; unquoted expansions split on blanks. Redirect failures print `bash: {target}: Permission denied` (or `No such file or directory`) with the denial note, and the command doesn't run. Pipes pass `out` as the next command's `stdin`; `tty` is false inside a pipe or a redirect. An empty line leaves `status` alone.
- Commands: `pwd` (`-L` default, `-P` physical; bash's errors for others); `cd` (none → home, `-` → `OLDPWD` and prints it, `..`, logical paths through symlinks, `bash: cd: {dir}: No such file or directory|Not a directory|Permission denied` + note, `bash: cd: too many arguments`); `echo` (`-n`); `cat` (files in order, stdin when none or `-`, `cat: {f}: No such file or directory|Is a directory|Permission denied` + note, exit 1 if any failed); `whoami`; `hostname` (reads `/etc/hostname`); `which` (prints each found path, exit 1 if any missing); `help` (`This practice shell has these commands:` then one line per command, name padded to 10, summary); `clear` (sets `clear`).

- [ ] **Step 1: Write the failing tests:**
  - `machine.test.ts`: `createShell().prompt()` = `"dev@shop-server:~$ "`; `cat /etc/hostname` → `"shop-server\n"`; `cat ~/shop/data/products.csv` starts `"id,name,category,price,stock\n1,Wireless Earbuds,Electronics,2499,"` and has 16 lines; `/var/log/shop/access.log` lines all match the combined format; every seeded `mtime` < `NOW`.
  - `shell.test.ts`: `pwd` → `/home/dev\n`; `cd /var//log/ && pwd` → `/var/log\n`; `cd / && cd .. && pwd` → `/\n` (Review Focus 2); `cd /bin && pwd && pwd -P` → `/bin\n/usr/bin\n`; `cd /root` → stderr `"bash: cd: /root: Permission denied\n"`, exit 1, a note starting `"/root is drwx------ root root"`; `cd -` after `cd /tmp` prints `/home/dev`; `cat /etc/shadow` → `"cat: /etc/shadow: Permission denied\n"`, exit 1, note `"/etc/shadow is -rw-r----- root shadow: reading it needs root or group shadow, and you are dev."`; `vim` → `"bash: vim: command not found\n"`, exit 127, the note listing the commands; `echo $HOME $USER` → `"/home/dev dev\n"`; `cat /nope; echo $?` → `1`; `echo hi > ~/note.txt && cat ~/note.txt` → `hi`, and the file is `-rw-rw-r-- dev dev`; `echo x > /etc/x` → `"bash: /etc/x: Permission denied\n"` and no file; `echo hi | cat` → `hi`; `cat < /etc/hostname` → `shop-server`; `which ls cd` → `"/usr/bin/ls\n"`, exit 1; `echo "hi` → `"bash: unexpected EOF while looking for matching `\"'\n"`, exit 2, status 2; Review Focus 1: `run("   ")` after `cat /nope` keeps status 1 and gives no chunks; Review Focus 4: `runAll("pwd\r\ncd /tmp\r\npwd")` → three results, the last stdout `/tmp\n`; `explainLine` of `cat /etc/hostname > copy.txt` → parts `cat` (command), `/etc/hostname` (operand, "an absolute path…"), `>` (redirect), `copy.txt` (operand "the file to write").
- [ ] **Step 2: Run** `pnpm vitest run packages/shell` — Expected: FAIL.
- [ ] **Step 3: Write** `machine.ts`, `shell.ts` and the commands.
- [ ] **Step 4: Run** `pnpm vitest run packages/shell && pnpm typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(shell): the shop server machine, the shell loop and its first commands`.

### Task 6: `ls`

**Files:**
- Create: `packages/shell/src/commands/ls.ts`, `packages/shell/src/commands/ls.test.ts`
- Modify: `packages/shell/src/commands/index.ts`

**Interfaces:**
- Consumes: Tasks 1, 2, 5.
- Produces: the `ls` command with flags `a` (show hidden, `.` and `..`), `A` (hidden without `.` and `..`), `l` (long format), `h` (human sizes with `-l`), `d` (the folder itself, not its contents), `1` (one per line), `F` (`/` after folders, `*` after programs, `@` after links); long names `all`, `almost-all`, `human-readable`, `directory`, `classify`.
- Behaviour: names sort bytewise; files given as operands list first, then each folder under a `{name}:` header with blank lines between when there's more than one operand; `tty` → `columns()` with GNU quoting (a leading space before unquoted names when any name in the listing is quoted), not a tty → one per line, unquoted; `-l` prints `total {blocks}` for folder listings (each entry's blocks: `ceil(size/4096)*4` for files with content, 4 for folders, 0 for links and empty files; `-h` → `total 24K`), then `mode links owner group size date name` with links (2 + subfolders for a folder, 1 otherwise), owner and group padded left, links and size right-aligned, `-> target` for links; errors `ls: cannot access '{p}': No such file or directory` (exit 2), `ls: cannot open directory '{p}': Permission denied` + note (exit 2).

- [ ] **Step 1: Write the failing tests** on `createShell()`:
  - `ls /` (tty) = the 18-name, 2-line layout from Task 2; `ls / | cat` = 18 lines.
  - `ls -a ~/shop` lists `.  ..  .env  README.md  data  scripts` in one line; `ls -F ~/shop` = `README.md  data/  scripts/`.
  - `ls -la ~/shop` starts `total 24`, and its `.env` line is `-rw-r--r-- 1 dev dev   {size} {date} .env` with the columns aligned to the longest size.
  - `ls -l /` shows `lrwxrwxrwx 1 root root    7 {date} bin -> usr/bin` and `drwxrwxrwt` for `tmp`.
  - `ls -ld /root` = `drwx------ 2 root root 4096 {date} /root`; `ls /root` → the permission error and note, exit 2; `ls /log` → the cannot-access error, exit 2.
  - Review Focus 3: after `echo hi > "my file"` and `echo hi > notes.txt` in an empty `/tmp/q`, `ls` = `"'my file'   notes.txt\n"` and `ls | cat` = `"my file\nnotes.txt\n"`.
- [ ] **Step 2: Run** `pnpm vitest run packages/shell/src/commands/ls.test.ts` — Expected: FAIL.
- [ ] **Step 3: Write** `ls.ts`. Each `{size}` and `{date}` above is computed from the seed in the test, not typed.
- [ ] **Step 4: Run** `pnpm vitest run packages/shell` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(shell): ls, laid out as GNU does`.

### Task 7: Lesson schema for Linux

**Files:**
- Create: `packages/schema/src/shell.ts`, `packages/schema/src/shell.test.ts`
- Modify: `packages/schema/src/index.ts` (export `ShellLesson`, `ShellStep`, `ShellTask`, `ShellStepTag`)

**Interfaces:**
- Produces:
  - `ShellTask = { id: /^[a-z0-9-]+$/; prompt; starter; hint; solution; check: "output" | "files" | "folder"; paths?: string[] }` (refine: `paths` non-empty exactly when `check` is `files`; starter and solution have no newline).
  - `ShellStepTag = "concept" | "command" | "predict" | "watch-out" | "pattern"`.
  - `ShellStep = { id; tag; title (1–60); body; commands?: string; hl?: number[]; expect?: { exit?: number; stdout?: string; contains?: string[]; cwd?: string }; predict?: { ask; options: string[2–4]; answer: number; why }; summary }`.
  - `ShellLesson = { id: /^linux-[a-z0-9-]+$/; home: "linux"; slug; topic; title (1–40); promise; minutes; level: 1 | 2 | 3; buildsOn: string[]; start?: { cwd?: string; user?: string }; walk: ShellStep[6–12]; syntax: { code; notes: string[] }; mistake; tasks: ShellTask[3–5]; cheatsheet: { heading; text: string[] }[] }` with refines: a walk has a predict and a watch-out step; a concept step has no commands; every other step has commands; a predict step has `predict`; the answer is one of the options; step ids unique; task ids unique.
- [ ] **Step 1: Write the failing tests:** a valid minimal lesson parses; each refine fails with its message.
- [ ] **Step 2: Run** `pnpm vitest run packages/schema/src/shell.test.ts` — Expected: FAIL.
- [ ] **Step 3: Write** `shell.ts` and the exports.
- [ ] **Step 4: Run** the test — Expected: PASS.
- [ ] **Step 5: Commit** `feat(schema): lessons for the Linux shell`.

### Task 8: The file view, the step runner and the checker

**Files:**
- Create: `packages/shell/src/tree.ts`, `packages/shell/src/walk.ts`, `packages/shell/src/check.ts`, and a test for each.

**Interfaces:**
- Consumes: Tasks 1–7.
- Produces:
  - `interface TreeRow { path: string; name: string; depth: number; kind: Kind; mode: string; owner: string; group: string; size: number; date: string; target?: string; open: boolean; here: boolean; change?: "new" | "changed"; locked?: boolean /* can't be listed by this user */; more?: number /* hidden rows after the first 30 */ }`; `treeView(shell: Shell, changes?: Change[]): TreeRow[]`: rows from `/` in bytewise order; a folder is open when it is the working directory, one of its ancestors, or an ancestor of a changed path, and the user can list it; the working directory shows hidden files too; an open folder with more than 30 entries shows 30 and a `more` count.
  - `type ShellStepRun = { kind: "none" } | { kind: "ran"; results: RunResult[]; shell: Shell; changes: Change[]; parts: Part[] }`; `runShellStep(step: ShellStep, start?: ShellLesson["start"]): ShellStepRun` (a fresh `createShell(start)`, each command line run in order; `parts` explains the last line).
  - `type ShellFeedback = { ok: true } | { ok: false; kind: "error" | "output" | "files" | "folder"; message: string; want?: string; got?: string }`; `checkShellTask(task: ShellTask, shell: Shell, last: RunResult | null, start?: ShellLesson["start"]): ShellFeedback`, comparing with a fresh machine that ran the solution:
    - nothing run yet → `{ ok: false, kind: "output", message: "Run a command to check it." }`;
    - `output`: equal stdout passes; a failed command with no output → `kind: "error"`, `"That command failed. It printed: {first stderr line}"`; otherwise `"The output isn't the one the task wants."` with `want`/`got`;
    - `folder`: equal `cwd` passes; else `"You're in {cwd}. This task ends in another folder."`;
    - `files`: for each path in order, the first difference: missing → `"{p} doesn't exist yet."`; extra → `"{p} still exists."`; kind → `"{p} is a file; it should be a folder."` (and the reverse); mode → each class that differs, as `"group can still read {p}"`, `"others can't run {p} yet"`, joined with "; "; owner → `"{p} belongs to {u}; it should belong to {v}."`; group likewise with "is in group"; content → `"{p} has different contents."` with `want`/`got`. Paths are shown with `~` for the home folder.
- [ ] **Step 1: Write the failing tests:** `treeView(createShell())` opens `/`, `/home`, `/home/dev` and lists `.bashrc` at depth 3 with `here` on `/home/dev`, `/root` collapsed and `locked`; after `echo hi > ~/note.txt` the row is `change: "new"`. `runShellStep` on a concept step → `none`; on `commands: "cd /var\nls"` → two results, last `cwd` `/var`. `checkShellTask` cases for each kind and message above, including a passing `ls /` for a task whose solution is `cd / && ls` (output check), `cd /var/log/shop` passing a folder task, and a files task with `paths: ["~/note.txt"]` reporting `"~/note.txt doesn't exist yet."`.
- [ ] **Step 2: Run** `pnpm vitest run packages/shell` — Expected: FAIL.
- [ ] **Step 3: Write** the three modules and export them from `index.ts`.
- [ ] **Step 4: Run** `pnpm vitest run packages/shell` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(shell): the file view, the step runner and the task checker`.

### Task 9: The Linux listing and lesson 1, with content checks

**Files:**
- Create: `content/linux/subject.ts`, `content/linux/file-system/lesson.ts`, `content/linux/linux.content.test.ts`
- Modify: `content/subjects.ts` (use `linux`), `content/index.ts` (`linuxLessons`, `getLinuxLesson(slug)`, `lessonFacts` for `linux` with `unit: "task"`, `lessonSummaries.available` includes Linux lessons), `content/content.test.ts` if its subject counts change.

**Interfaces:**
- Consumes: `ShellLesson` (Task 7), `runShellStep`, `checkShellTask`, `createShell` (Tasks 5, 8).
- Produces: `linuxLessons: ShellLesson[]`, `getLinuxLesson(slug: string): ShellLesson | undefined`.

The listing (builds-on by slug; `net:` = a Computer Networks lesson, `api:` = an APIs lesson):

| # | Module | slug | Topic | Hook title | Builds on |
|---|---|---|---|---|---|
| 1 | Getting around | file-system | File system hierarchy | One tree, starting at / | — |
| 2 | Getting around | ls-cd-pwd | ls, cd, pwd | Where am I, and what's in here? | 1 |
| 3 | Getting around | mkdir-touch | mkdir, touch | Make folders and empty files | 2 |
| 4 | Getting around | cp-mv-rm | cp, mv, rm | Copy, move, delete: there's no undo | 3 |
| 5 | Getting around | reading-files | cat, less, head, tail | Read a whole file, or just its end | 2 |
| 6 | Permissions and users | users-groups | Users and groups | Who you are, and the groups you're in | — |
| 7 | Permissions and users | chmod | Permissions (chmod) | Nine switches on every file | 6 |
| 8 | Permissions and users | chown | Ownership (chown) | Hand a file to someone else | 6, 7 |
| 9 | Finding and combining | grep | grep | Find the lines that match | 5 |
| 10 | Finding and combining | find | find | Search the tree by name, size or age | 2 |
| 11 | Finding and combining | pipes | Pipes and redirection | Join small commands into one | 9 |
| 12 | Processes | processes | Processes (ps, top) | Every running program has a number | — |
| 13 | Processes | signals | kill and signals | Ask a program to stop, or make it | 12 |
| 14 | Processes | systemd | systemd and services | Keep the shop running after a reboot | 13 |
| 15 | Processes | cron | cron jobs | Run the backup at 2:00 every night | 12 |
| 16 | Shell environment | environment | Environment variables | Settings every program inherits | 12 |
| 17 | Shell environment | bash-scripting | Bash scripting | Save your commands and run them again | 11, 16 |
| 18 | Shell environment | packages | Package managers | Install a tool and everything it needs | 6 |
| 19 | Remote and network | ssh | SSH | Log in with a key, not a password | 6, net:tls |
| 20 | Remote and network | network-tools | curl, ping, netstat | Is the server up, and listening? | net:ports-sockets, net:latency, api:request-and-response |

Summaries follow the HLD's "what the animation shows", told with the shop server. Subject blurb stays "Files, permissions, processes and pipes, in a practice shell that runs in your browser."

Lesson 1 walk (8 steps; start: `/home/dev`):

| id | tag | commands | expect |
|---|---|---|---|
| one-tree | concept | — | — (panel: the file view from `/`) |
| the-root | command | `ls /` | exit 0, stdout = the 18-name, 2-line layout |
| where-you-start | command | `pwd` | stdout `/home/dev\n` |
| settings | command | `ls /etc` then `cat /etc/hostname` | last stdout `shop-server\n` |
| logs | predict | `ls /var/log/shop` | stdout `access.log  error.log\n`; ask "Where would the shop's log files be?", options `/etc/shop`, `/var/log/shop`, `/usr/shop`, answer 1 |
| programs | command | `which ls cat` | stdout `/usr/bin/ls\n/usr/bin/cat\n` |
| roots-home | watch-out | `ls /root` | exit 2, contains `ls: cannot open directory '/root': Permission denied` |
| walk-a-path | pattern | `cd /var` then `ls log` then `ls /log` | exit 2, contains `ls: cannot access '/log': No such file or directory` (a path starting with / starts at the root; any other starts where you are) |

Lesson 1 tasks: `print-where` (output; solution `pwd`, starter `ls`), `list-root` (output; `ls /`, starter `ls`), `server-name` (output; `cat /etc/hostname`, starter `ls /etc`), `go-to-logs` (folder; `cd /var/log/shop`, starter `cd /var`).

- [ ] **Step 1: Write the failing content tests** (`linux.content.test.ts`):
  - the subject lists 20 lessons in the six modules above, in order, every hook title 1–40 characters, `available` only for written lessons, lesson 1 first with its title.
  - builds-on: a `linux-` id comes earlier in the listing; any other id is a lesson that exists (`net-…`, `api-…`).
  - `getLinuxLesson("file-system")?.id === "linux-file-system"`; `lessonFacts("linux", "file-system")` → `{ unit: "task", steps: 4 }`.
  - per lesson: `ShellLesson.safeParse` has no issues; slug/topic/title/buildsOn match the listing.
  - per walk step (via `runShellStep`): concept → `none`; otherwise the last result's `exit`, `stdout`, `contains` (in stdout + stderr) and `cwd` match `expect`.
  - per task: the starter parses and runs; the starter doesn't pass; the solution passes; no walk step's commands pass it (run each step's commands, then check its last result).
- [ ] **Step 2: Run** `pnpm vitest run content/linux content/content.test.ts` — Expected: FAIL.
- [ ] **Step 3: Write** `subject.ts`, the lesson, and the `index.ts` and `subjects.ts` wiring.
- [ ] **Step 4: Run** `pnpm test:content` — Expected: PASS (all subjects).
- [ ] **Step 5: Commit** `feat(linux): the 20-lesson listing and lesson 1, File system hierarchy`.

### Task 10: Terminal, file view, breakdown and walkthrough

**Files:**
- Create: `apps/web/ui/shell/Terminal.tsx`, `apps/web/ui/shell/FileView.tsx`, `apps/web/ui/shell/Breakdown.tsx`, `apps/web/ui/shell/ShellWalkthrough.tsx`, `apps/web/ui/shell/shell.css`, `apps/web/ui/shell/Terminal.test.tsx`, `apps/web/ui/shell/ShellWalkthrough.test.tsx`
- Modify: `apps/web/ui/sql/StepPredict.tsx` only if its prop type doesn't already accept `{ ask; options; answer; why }`.

**Interfaces:**
- Consumes: `RunResult`, `TreeRow`, `Part`, `runShellStep`, `treeView` (Tasks 5, 8).
- Produces:
  - `Terminal({ entries: RunResult[]; prompt: string; value: string; onChange(v: string): void; onSubmit(line: string): void; onClear(): void; disabled?: boolean; label: string })`: a log of past entries (prompt, the line, output with `err` and `note` styled apart) and a real `<input aria-label={label}>`; Enter submits; ArrowUp/ArrowDown walk past lines; Ctrl+L clears; Ctrl+C empties the input; a paste of several lines (Review Focus 4) submits each line in turn, dropping `\r`.
  - `FileView({ rows: TreeRow[] })`: an indented tree with each row's mode, owner, group, size and date, the working folder marked "you are here", changed rows marked "new"/"changed", locked folders marked "can't list".
  - `Breakdown({ parts: Part[] })`: one chip per part, its text in code and its label above, the note below.
  - `ShellWalkthrough({ lesson: ShellLesson })`: the APIs walkthrough's frame (step count, tag, title, body, the step's commands with `hl` lines, predict, Describe this step, Back/Next, dots, arrow keys, `?step=` links) with panels Terminal, Files and Breakdown (concept steps: Files only, from a fresh machine); a predict covers Terminal and Files until answered.
- [ ] **Step 1: Write the failing tests:** typing `pwd` and pressing Enter calls `onSubmit("pwd")`; ArrowUp after two entries puts the last line back; Ctrl+L calls `onClear`; pasting `"pwd\r\nls"` calls `onSubmit` twice; an entry with an `err` chunk renders it with class `t-err` and a note with `t-note`. Walkthrough on lesson 1: step 1 shows the Files panel only with `/` and `home`; Next → the Terminal panel shows `dev@shop-server:~$ ls /` and `bin   dev  home`; on the predict step the terminal is covered until an option is picked; the Breakdown panel on `which ls cat` shows chips `which`, `ls`, `cat`.
- [ ] **Step 2: Run** `pnpm vitest run apps/web/ui/shell` — Expected: FAIL.
- [ ] **Step 3: Write** the components and `shell.css` (the terminal dark on both themes, monospace, 80 columns wide with horizontal scroll).
- [ ] **Step 4: Run** `pnpm vitest run apps/web/ui/shell` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): a terminal, file view and breakdown for Linux walkthroughs`.

### Task 11: Task view, lesson page and cheatsheet

**Files:**
- Create: `apps/web/ui/shell/ShellLessonView.tsx`, `apps/web/ui/shell/ShellFeedbackCard.tsx`, `apps/web/ui/shell/ShellLessonView.test.tsx`
- Modify: `apps/web/app/[subject]/[slug]/page.tsx` (static params, `linux` lessons render `ShellLessonView`, `shell.css` import, page class `sql-page shell-page`), `apps/web/app/[subject]/[slug]/cheatsheet/page.tsx` (Linux lessons use the task cheatsheet layout)

**Interfaces:**
- Consumes: Tasks 8–10; `getLinuxLesson` (Task 9); the store's `getPref`/`setPref`/`saveStep`/`getProgress` as the APIs view uses them.
- Produces: `ShellLessonView({ slug })`: the walkthrough, then the APIs task grid: Syntax and the task list with the common mistake on the left; in the middle the task prompt, Hint, Show solution (enabled after the first command; "Put it in the terminal" types the solution at the prompt), a status line, the Terminal for this task (its own machine, kept while the page is open), and Reset ("Start this task over"); on the right the feedback card, a Files card (`treeView` of this task's machine with its changes) and a Breakdown card for the last command. After every submitted line: run it, append the result, then `checkShellTask`; a pass is saved as for APIs (`linux-tasks:{id}`). `ShellFeedbackCard({ feedback, onNext })` shows ok/kind/message, and `want`/`got` as "Should print" / "Printed" blocks.
- [ ] **Step 1: Write the failing tests:** the first task's terminal opens with its starter at the prompt; submitting `pwd` on `print-where` shows "Task solved" and ticks the task; submitting `ls` on `list-root` shows "The output isn't the one the task wants." with both blocks; Show solution is disabled until a command runs, then "Put it in the terminal" fills the input; Reset clears the transcript and the machine (`cd /tmp` then Reset → the prompt is back at `~`); switching tasks keeps each task's transcript.
- [ ] **Step 2: Run** `pnpm vitest run apps/web/ui/shell` — Expected: FAIL.
- [ ] **Step 3: Write** the views and the route and cheatsheet wiring.
- [ ] **Step 4: Run** `pnpm vitest run apps/web && pnpm typecheck && pnpm -w run lint` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): Linux lesson pages with a practice terminal per task`.

### Task 12: Smoke checks in a real browser

**Files:**
- Modify: `apps/web/e2e/lesson_smoke.py` (add `linux_subject`, `linux_walkthrough`, `linux_tasks` and list them in `main`)

- [ ] **Step 1: Write the flows:** `linux_subject` — `/linux` shows "20 lessons in 6 modules · 1 open now" and lesson 1 links in; the Home card for Linux shows "1 of 20 open". `linux_walkthrough` — `/linux/file-system?step=the-root` shows `bin   dev  home` in the Terminal panel; the predict step covers the terminal until answered; `?step=roots-home` shows the permission note. `linux_tasks` — on `/linux/file-system`, type `pwd` in the terminal and press Enter: "Task solved"; the second task's terminal starts fresh; Reset empties it.
- [ ] **Step 2: Run** the dev server and `python3 /tmp/smk/run.py http://localhost:3123 linux_subject linux_walkthrough linux_tasks` — Expected: three `ok` lines.
- [ ] **Step 3: Commit** `test(web): smoke-check the Linux subject, walkthrough and tasks`.

## Closing checks

- `timeout 590 pnpm vitest run` — all green.
- `pnpm -w run lint`, `pnpm typecheck`, `(cd apps/web && npx next build)` — all pass.
- The APIs and SQL smoke flows still pass (`api_subject api_tasks sql_subject`).
