# Linux PR 6: Shell environment (lessons 16–18) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lessons 16 (environment variables), 17 (bash scripting) and 18 (package managers) open on the Linux page. The practice shell gains what they teach: shell variables and an exported environment, a bash grammar with if/for/while/functions and heredocs, multi-line input at a `> ` prompt, and apt with a small repository that installs jq.

**Architecture:**
- `parse.ts` becomes a lexer plus a recursive-descent parser that produces a command list. Each command is a simple command or a compound one.
- `Shell` runs that list through one interpreter, used at the prompt, in scripts, in `bash -c`, by `source` and by cron. Output goes to sinks that nest: terminal, buffer or file. Stdin is a cursor that `read` consumes a line at a time.
- Variables live in one map with an `exported` set. Child shells and programs get the exported ones.
- apt keeps an installed-package table on the machine. Installing writes the package's real files, so `which jq` and files checks see them.

**Tech Stack:** TypeScript (packages/shell, packages/schema, content), React (apps/web/ui/shell), Vitest, Python Playwright smoke tests.

**Spec:** docs/superpowers/specs/2026-12-24-linux-design.md. Lessons 16–18 are in content/linux/subject.ts, module "Shell environment".

## Global Constraints

- Output matches real tools as captured on Ubuntu 24.04 in this session: bash 5.2.21, apt 2.7, jq 1.7.1-3ubuntu0.24.04.4 (`jq --version` prints `jq-1.7`) and coreutils.
- Where a form wasn't captured, the code says so in a ledger ruling.
- Starters and solutions stay one command line each. Multi-line input exists only in walkthrough steps and in what the learner types.
- Every unsupported feature prints a note naming what this shell does instead. Never a fake error. The unsupported features are: `case`, arrays, `eval`, `exec`, `trap`, `&`, and parameter forms beyond `:- := :+ # ## % %%` and `${#…}`.
- Lesson ids: `linux-environment`, `linux-bash-scripting`, `linux-packages`. Titles, topics and buildsOn come from the listing in subject.ts.
- Unsigned commits: `git -c commit.gpgsign=false commit`.
- Don't run prettier. Tidy `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` and `apps/web/e2e/__pycache__` after any dev server or build.

## Review Focus

1. **A learner at the prompt can always get out.** An unclosed quote, `if` or heredoc shows `> `, and Ctrl+C drops it. A syntax error clears the buffer. apt's `[Y/n]` takes one line: `n`, or anything but y/Y/Enter, prints `Abort.` and exits 1. (Tasks 4, 6)
2. **Exported vs not, in every child.** `bash -c`, scripts, `sh -c`, cron and `sudo` see only exported variables, or sudo's reset environment. A prefix assignment (`X=1 cmd`) reaches that one command and leaves no shell variable. `source` changes the current shell. (Tasks 2, 3)
3. **set -e follows bash's exceptions.** No exit in an if/while condition, on the left of `&&`/`||`, or after `!`. The script stops at the first other failure, with that command's status. (Task 2)
4. **Errors carry the right name and line.**
   - Script: `./s.sh: line N: …`
   - `bash -c`: `bash: line 1: …`
   - Syntax errors in scripts add the line's text, and in `-c` say `bash: -c: line N:`.
   - At the prompt: `bash: syntax error near unexpected token`.
   (Tasks 1, 4)
5. **Scripts are checked by behaviour, not text.** A script task copies the learner's file into a fresh machine and compares each probe's output and exit status. A correct script written another way passes; a script that isn't executable, or prints the wrong thing, fails with a clear message. (Task 5)

---

### Task 1: The grammar

**Files:**
- Modify: `packages/shell/src/parse.ts`, `packages/shell/src/index.ts`, `packages/shell/src/shell.ts` (explainLine reads the new shape)
- Test: `packages/shell/src/parse.test.ts`

**Interfaces:**
- Produces:
  - `parseScript(text: string): { ok: true; list: Item[] } | { ok: false; message: string; incomplete: boolean; line: number; text?: string }`
  - `parseLine(line)` stays as `parseScript` for one line.
  - `Item { pipeline: Command[]; bang: boolean; then?: "&&" | "||" | ";" | "\n" }`.
  - `Command`:
    - `Simple { assigns: Assign[]; words; redirects; start; end; line }`
    - `{ kind: "if"; branches: { cond: Item[]; body: Item[] }[]; otherwise?: Item[] }`
    - `{ kind: "for"; name; words: Word[] | null; body }`
    - `{ kind: "while" | "until"; cond; body }`
    - `{ kind: "group" | "subshell"; body }`
    - `{ kind: "function"; name; body: Command }`
    - `{ kind: "arith"; expr: string }`
    - `{ kind: "test"; words: Word[] }` (that is, `[[ … ]]`)
    - each compound with `redirects` and `line`.
  - `Assign { name; append: boolean; value: Word }`.
  - `Redirect.op` adds `"<<" | "<<-" | "<<<"`, and `Redirect.body?: string` holds a heredoc's text: quoted delimiter means `body` is literal; unquoted means it gets parsed as a double-quoted word into `bodyWord`.
  - `WordPart` adds:
    - `{ kind: "arith"; expr; quoted }`
    - `{ kind: "param"; name; op?: ":-" | ":=" | ":+" | "#" | "##" | "%" | "%%" | "len"; arg?: Word; quoted }`
    - positional names `1`–`9`, `#`, `@`, `*`, `0`.

- [ ] **Step 1: Write the failing tests** in parse.test.ts:
  - `reads if/elif/else, for, while, until, groups, subshells and functions into commands`
  - `reads assignments before a command and alone, NAME+=, and keeps a=b as a word after the command name`
  - `reads heredocs (quoted and not, <<- strips tabs) and here-strings`
  - `reads $(( )), ${#x} ${x:-y} ${x%.*} and positional parameters`
  - `reports input that needs more lines as incomplete`
    - Cases: `if true`, `for x in a`, `echo "a`, `cat <<EOF`, `echo a |`, `a &&`, `f() {`, and a trailing `\`.
    - None of them is a syntax error.
  - `names the unexpected token and its line as bash does`
    - `echo a; fi` gives ``syntax error near unexpected token `fi'``, line 1.
    - The `for x in 1 2\necho $x\ndone` case is reported at line 2 with token `echo`.
    - `if true; then echo` followed by end of input is incomplete.
  - The existing parse tests are kept, adjusted to the Item shape.
- [ ] **Step 2: Run** `pnpm vitest run packages/shell/src/parse.test.ts`. Expected: the new tests fail.
- [ ] **Step 3: Implement.**
  - Write a lexer that knows command position. Reserved words count only at command start, and `[[ … ]]` keeps `< > && || ( )` as words.
  - Newlines are separators.
  - Heredoc bodies are read after the line that opens them.
  - explainLine labels simple commands as before. For a compound, it labels its keywords (`if`, `then`, `for`, …) as role `operator`, with a short note.
- [ ] **Step 4: Run** the parse tests plus `packages/shell`. Expected: all pass. The earlier parse cases only change shape.
- [ ] **Step 5: Commit** `feat(shell): a bash grammar: compound commands, heredocs, assignments`.

### Task 2: The interpreter

**Files:**
- Create: `packages/shell/src/arith.ts` (the `$(( ))` and `(( ))` evaluator), `packages/shell/src/interp.test.ts`
- Modify: `packages/shell/src/shell.ts`, `packages/shell/src/script.ts`, `packages/shell/src/commands/types.ts`

**Interfaces:**
- Consumes: Task 1's AST.
- Produces:
  - `Shell.vars` (renamed from `env`, still a `Map`), `Shell.exported: Set<string>`, `Shell.exportedEnv(): Map<string,string>` in bash's order (FNV-1 32-bit hash of the name, 1024 buckets, ascending), `Shell.positional: string[]`, `Shell.functions`, `Shell.aliases`, `Shell.options: { errexit; xtrace; nounset; pipefail }`.
  - `ctx.stdin` stays a string, the rest of the input. `ctx.input?: { text: string; pos: number }` lets `read` take one line.
  - Control signals, as classes: `ExitSignal(status)`, `ReturnSignal(status)`, `LoopSignal(kind, n)`.
  - `Shell.runList(items, io)` and `Shell.child(mode, body)`. In a child, only exported variables stay, SHLVL goes up by 1, and positional parameters are set.

- [ ] **Step 1: Write the failing tests** in interp.test.ts. Expected outputs are from this session's bash captures.
  - `keeps shell variables apart from the environment`
    - `GREETING=hello; bash -c 'echo "[$GREETING]"'` prints `[]`; after `export GREETING`, it prints `[hello]`.
    - `X=1 bash -c 'echo $X'; echo "[$X]"` prints `1` then `[]`.
  - `runs if, for, while, until, groups, subshells and functions`
    - Includes `return` status, `local`, and `break`/`continue` plus their outside-a-loop message: ``bash: break: only meaningful in a `for', `while', or `until' loop``, status 0.
  - `expands $(( )), braces, ${…} forms, "$@" and $#`
    - `echo {a,b}x {01..03} {3..1} {1..10..3}` prints `ax bx 01 02 03 3 2 1 1 4 7 10`.
    - `echo $((7 / 2)) $((7 % 3)) $((2 ** 10)) $((010)) $((-5 / 2))` prints `3 1 1024 8 -2`.
    - `$((1/0))` at the prompt prints `bash: 1/0: division by 0 (error token is "0")` and the rest of the line doesn't run.
  - `reads stdin a line at a time`
    - `while IFS=, read -r id name; do echo "$name"; done < ~/shop/data/customers.csv` prints each name.
    - A pipe into while works.
    - `read -r a b <<< "one two three"` gives `[one][two three]`.
  - `stops at the first failure with set -e, except where bash doesn't` (Review Focus 3).
  - `traces with set -x` prints `+ echo hi` on stderr, then `+ x=3`.
  - `fails a pipeline on its last command, or on any with pipefail`.
- [ ] **Step 2: Run** `pnpm vitest run packages/shell/src/interp.test.ts`. Expected: they fail.
- [ ] **Step 3: Implement.**
  - Sinks are `term | buffer | file`. A file sink truncates on open and appends as text arrives.
  - runSimple becomes runCommand over any Command.
  - Assignments: values get no splitting and no globbing. A prefix assignment is temporary, and exported to programs.
  - xtrace quotes words that hold blanks the way bash does.
  - `$((…))` and `-u` errors abort the line at the prompt and end a script, with bash's wording.
- [ ] **Step 4: Run** `pnpm vitest run packages/shell content/linux`. Expected: all pass, earlier lessons included.
- [ ] **Step 5: Commit** `feat(shell): run compound commands, functions and loops, with set -e/-x/-u and pipefail`.

### Task 3: Builtins and the login environment

**Files:**
- Create: `packages/shell/src/commands/vars.ts` with:
  - export, unset, declare/typeset, local, set, shift, read, printf, test/[, true/false/:, source/., type, hash, alias/unalias, return/break/continue;
  - env and printenv as programs.
- Modify:
  - `packages/shell/src/shell.ts`: seeded login environment, sourcing `~/.profile` in createShell, alias expansion at the prompt only, the hash table, lookup with an empty PATH.
  - `packages/shell/src/commands/time.ts`: TZ.
  - `packages/shell/src/machine.ts`: printenv 39424 and env 47480 in /usr/bin.
  - `packages/shell/src/commands/sudo.ts`: sudo's reset environment.
- Test: `packages/shell/src/commands/vars.test.ts`

**Interfaces:**
- Consumes: Task 2's variables and signals.
- Produces:
  - The starting exported environment is SHELL, PWD, LOGNAME, XDG_SESSION_TYPE=tty, MOTD_SHOWN=pam, HOME, LANG=C.UTF-8, SSH_CONNECTION=`203.0.113.50 51822 10.0.1.25 22`, LESSCLOSE, XDG_SESSION_CLASS=user, TERM=xterm-256color, LESSOPEN, USER, SHLVL=1, XDG_SESSION_ID=3, XDG_RUNTIME_DIR=/run/user/1000, SSH_CLIENT=`203.0.113.50 51822 22`, XDG_DATA_DIRS, PATH, DBUS_SESSION_BUS_ADDRESS and SSH_TTY=/dev/pts/0. OLDPWD is exported but unset until the first cd.
  - PATH: `/home/dev/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/usr/games:/usr/local/games:/snap/bin`, once ~/.bashrc has run.
  - Shell-only variables: HOSTNAME, BASH=/usr/bin/bash, BASH_VERSION=`5.2.21(1)-release`, UID, EUID, PPID=1466, IFS, PS1, PS2=`> ` and PS4=`+ `.

- [ ] **Step 1: Write the failing tests** in vars.test.ts:
  - `prints the environment in bash's order, with _ last`
    - The order is checked against the capture: SHELL, PWD, LOGNAME, … SSH_TTY, then `_=/usr/bin/env`.
    - `export SHOP_ENV=staging` puts it after LANG.
  - `export -p, declare -p, unset, and export's invalid-name error`
    - Covers `declare -x GREETING="hello"`, `declare -- X="1"`, and ``bash: export: `1X=2': not a valid identifier``.
  - `printenv prints values, exits 1 for any missing name`
  - `type and hash`:
    - `cd is a shell builtin`, `ls is /usr/bin/ls`, then `ls is hashed (/usr/bin/ls)` after ls has run;
    - `ll is aliased to `ls -alF'`;
    - a function's listing;
    - `bash: type: nope: not found`, status 1;
    - `hash: hash table empty`.
  - `source runs a file in this shell; . with a missing file says so`
  - `test and [ with bash's errors`:
    - ``[: missing `]'``
    - `[: abc: integer expression expected` (status 2)
    - `[: b: binary operator expected`
  - `printf's formats`: `%s %d %5s %-5s %.2f`, with the format reused for extra arguments.
  - `TZ picks the time zone for one command`:
    - Asia/Kolkata gives `Sun Nov  1 15:30:00 IST 2026`;
    - America/New_York gives `05:00:00 EST`;
    - Europe/London gives `GMT`;
    - an unknown `Mars/Phobos` gives `Mars`.
  - `an empty PATH finds nothing`: `bash: ls: No such file or directory`, status 127.
  - `sudo resets the environment`: `export SHOP_ENV=x; sudo printenv SHOP_ENV` exits 1.
  - `nano and vim say how to write a file without an editor` (a note).
- [ ] **Step 2: Run** `pnpm vitest run packages/shell/src/commands/vars.test.ts`. Expected: they fail.
- [ ] **Step 3: Implement.** Aliases expand only for a command typed at the prompt; scripts and `bash -c` don't expand them, as in non-interactive bash.
- [ ] **Step 4: Run** `pnpm vitest run packages/shell content/linux apps/web/ui/shell`. Expected: all pass. Earlier lessons whose outputs show PATH or `env` are re-checked.
- [ ] **Step 5: Commit** `feat(shell): variables, the login environment, type/hash/alias, test, printf, source, TZ`.

### Task 4: Scripts, `bash -c` and multi-line input

**Files:**
- Modify: `packages/shell/src/script.ts`, `packages/shell/src/commands/shells.ts`, `packages/shell/src/shell.ts`, `packages/shell/src/cron.ts`
- Test: `packages/shell/src/script.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:
  - `RunResult.waiting?: "more" | "answer"`.
  - `Shell.prompt()` returns `> ` while input is pending, and the asking program's prompt while waiting for an answer.
  - `Shell.cancelInput(): RunResult` prints `^C` and drops what was pending.
  - `Shell.ask(question, onAnswer)` is for programs like apt.
  - `runScript(sh, shown, abs, args, ctx, dash)` reads the file one complete command at a time.

- [ ] **Step 1: Write the failing tests** in script.test.ts:
  - `runs a script's commands until a syntax error, with bash's two lines`:
    - `./tok.sh: line 3: syntax error near unexpected token `fi'` and ``./tok.sh: line 3: `fi'``, status 2, after `a` is printed;
    - an unclosed if gives `line 6: syntax error: unexpected end of file`.
  - `passes arguments: $#, $1, "$@", shift, $0, exit N` (the args.sh capture).
  - `names errors by script and line`: `./spaces.sh: line 2: name: command not found`, then `name is `.
  - `runs a file with no #! line as bash`
  - `bash -c names errors bash: line 1, and bash -x traces`
  - `takes more lines at a > prompt until the command is whole`:
    - `cat > ~/hi.sh <<'EOF'` is followed by lines and `EOF`;
    - each result before the end has `waiting: "more"` and prompt `> `;
    - the file then holds the lines.
  - `drops pending input on Ctrl+C`
  - `clears pending input after a syntax error`
- [ ] **Step 2: Run** `pnpm vitest run packages/shell/src/script.test.ts`. Expected: they fail.
- [ ] **Step 3: Implement.**
  - `bash -c` syntax errors print `bash: -c: line N: …` plus the quoted line.
  - Cron jobs run through the same interpreter in dash mode.
- [ ] **Step 4: Run** `pnpm vitest run packages/shell content/linux`. Expected: all pass, including lesson 15's backup.
- [ ] **Step 5: Commit** `feat(shell): scripts through the interpreter, and a > prompt for unfinished input`.

### Task 5: Environment and script checks

**Files:**
- Modify: `packages/schema/src/shell.ts` (`check` gains `"environment"` and `"script"`; `variables?: string[]`; `probes?: string[]`; refine rules), `packages/schema/src/shell.test.ts`, `packages/shell/src/check.ts`, `packages/shell/src/check.test.ts`, `apps/web/ui/shell/ShellFeedbackCard.tsx`
- Test: `packages/shell/src/check.test.ts`

**Interfaces:**
- Produces:
  - `environment`: for each name in `variables`, compares whether it is set, its value and whether it is exported, against the solution's shell. The messages:
    - "SHOP_ENV isn't set."
    - "SHOP_ENV is dev; it should be staging."
    - "SHOP_ENV is set but not exported, so programs you start won't see it."
    - "SHOP_ENV is exported; it should stay in this shell."
    - "SHOP_ENV is still set; it should be unset."
  - `script`: copies each file in `paths` (content, mode, owner) into a fresh machine, then runs each probe there and in the solution's machine. It compares stdout, stderr and exit status. The messages:
    - "~/greet.sh doesn't exist yet."
    - "`~/greet.sh Ada` should print … " (with want/got).
    - "`~/greet.sh` exits with 126; it should exit with 0."
  - Feedback card titles: "Check the variables", "Check the script".

- [ ] **Step 1: Write the failing tests:**
  - `compares variables by value and by whether they're exported`
  - `checks a script by running it, whatever it's written like`: `printf`-based and heredoc-based scripts both pass, and a non-executable one fails with the exit-status message.
  - `the schema requires variables for environment tasks and paths plus probes for script tasks`
- [ ] **Step 2: Run** `pnpm vitest run packages/shell/src/check.test.ts packages/schema`. Expected: they fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command. Expected: pass.
- [ ] **Step 5: Commit** `feat(shell): environment and script task checks`.

### Task 6: apt, dpkg and jq

**Files:**
- Create: `packages/shell/src/apt.ts` (the repository and the installed table), `packages/shell/src/commands/apt.ts` (apt, apt-get, dpkg), `packages/shell/src/commands/jq.ts`, `packages/shell/src/commands/apt.test.ts`, `packages/shell/src/commands/jq.test.ts`
- Modify: `packages/shell/src/machine.ts`:
  - /usr/bin/apt, apt-get and dpkg;
  - /var/lib/dpkg/lock-frontend (root 0640);
  - `/srv/shop-api/package.json`, root 0644, content as captured in this session.

**Interfaces:**
- Produces:
  - Repository entries:
    - jq 1.7.1-3ubuntu0.24.04.4 (noble-updates/main, 65.8 kB, Installed-Size 113, depends libjq1 =, "lightweight and flexible command-line JSON processor")
    - libjq1 (144 kB, 371)
    - libonig5 6.9.9-1build1 (noble/main, 172 kB, 629)
    - tree 2.1.1-2ubuntu3.24.04.2 (47.4 kB, 108)
    - curl and libcurl4t64 8.5.0-2ubuntu10.17: installed as 10.16, so upgradable.
  - Installed packages carry a manual or auto mark.
  - `apt install` writes `/usr/bin/jq` (root 0755), `/usr/lib/x86_64-linux-gnu/libjq.so.1.0.4`, `/usr/lib/x86_64-linux-gnu/libonig.so.5.4.0` and `/usr/share/doc/jq/`.
  - jq covers `.` `.a.b` `."a"` `.[n]` `.[]` `|` `,` `keys` `keys[]` `length` `select(…)` with `== != < <= > >=`, plus `-r` and `-c`. Anything else gets the jq compile error and a note.

- [ ] **Step 1: Write the failing tests:**
  - `apt install without root fails on the dpkg lock`: two `E:` lines, status 100. Off a terminal, the apt WARNING line comes first.
  - `apt install jq asks, then installs jq and its two libraries`: the captured transcript.
    - The noble-updates Get lines; "Selecting previously unselected package …"; "Setting up …"; the man-db and libc-bin triggers.
    - `waiting: "answer"` after the question; `n` prints `Abort.`, status 1.
    - With `-y`, nothing is asked.
  - `apt remove leaves the libraries for autoremove`: the captured lines and freed sizes.
  - `apt update, list --installed, list --upgradable, search and show print apt's formats`
  - `dpkg -l and dpkg -L`
  - `jq formats JSON and picks fields as jq 1.7.1 does`:
    - the package.json captures;
    - `.dependencies | keys`, `-r … keys[]`, `length`, `.nope` giving null;
    - `Could not open file nope.json` (status 2);
    - the parse error.
  - `jq isn't there until it's installed`: `bash: jq: command not found`, plus a note naming `sudo apt install jq`.
- [ ] **Step 2: Run** `pnpm vitest run packages/shell/src/commands/apt.test.ts packages/shell/src/commands/jq.test.ts`. Expected: they fail.
- [ ] **Step 3: Implement.** apt asks through `Shell.ask` only at the prompt. Elsewhere it reads its answer from stdin, and EOF means `Abort.`
- [ ] **Step 4: Run** `pnpm vitest run packages/shell`. Expected: pass.
- [ ] **Step 5: Commit** `feat(shell): apt and dpkg with a small repository, and jq`.

### Task 7: The terminal for multi-line input

**Files:**
- Modify: `apps/web/ui/shell/Terminal.tsx` (Ctrl+C calls `onInterrupt`; a multi-line paste submits every line), `apps/web/ui/shell/ShellLessonView.tsx` (no check or breakdown while `waiting`; Ctrl+C cancels), `apps/web/ui/shell/Terminal.test.tsx`, `apps/web/ui/shell/ShellLessonView.test.tsx`

- [ ] **Step 1: Write the failing tests:**
  - `shows > while a heredoc is open and checks only when the command is whole`
  - `Ctrl+C drops unfinished input and shows ^C`
- [ ] **Step 2: Run** `pnpm vitest run apps/web/ui/shell`. Expected: they fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command. Expected: pass.
- [ ] **Step 5: Commit** `feat(web): the practice terminal takes multi-line input`.

### Task 8: Lesson 16, environment variables

- **Walk (9 steps):**
  1. `environment` (concept);
  2. `printenv`: `printenv HOME USER SHELL`;
  3. `env`: `env`, the whole list in bash's order;
  4. `shell-var`: `GREETING=hello`, then `echo $GREETING`;
  5. `not-exported` (predict): `GREETING=hello`, then `bash -c 'echo "[$GREETING]"'`. Options "[hello]", "[]", "an error"; answer 1;
  6. `export`: `export GREETING=hello`, then `bash -c 'echo "[$GREETING]"'`;
  7. `one-command`: `SHOP_ENV=staging printenv SHOP_ENV`, then `printenv SHOP_ENV`;
  8. `path`: `echo $PATH`, then `type ls cd`;
  9. `bashrc` (pattern): `echo 'export SHOP_ENV=staging' >> ~/.bashrc && source ~/.bashrc && printenv SHOP_ENV`.
- **Watch-out** (in step 5 or a 10th step): `sudo printenv SHOP_ENV` after export prints nothing, because sudo resets the environment.
- **Tasks:**
  - `shell-value`: output, `printenv SHELL`; starter `printenv HOME`;
  - `export-env`: environment [SHOP_ENV], `export SHOP_ENV=staging`; starter `SHOP_ENV=staging`;
  - `path-add`: environment [PATH], `export PATH="$PATH:/opt/reports"`; starter `echo $PATH`;
  - `kolkata`: output, `TZ=Asia/Kolkata date`; starter `date`.
- [ ] Steps as in PR 5: add the slug to the written list (watch it fail), write and register the lesson, run the mutation check, commit `feat(linux): lesson 16, environment variables`.

### Task 9: Lesson 17, bash scripting

- **Walk (10 steps):**
  1. `script` (concept);
  2. `heredoc`: `cat > ~/hello.sh <<'EOF'`, then the lines `#!/bin/bash` and `echo "Hello, $USER"`, then `EOF`, then `bash ~/hello.sh`;
  3. `run-it`: `chmod +x ~/hello.sh && ~/hello.sh`;
  4. `no-spaces` (watch-out): `name = Ada`;
  5. `arguments`: write `~/greet.sh` printing `Hello, ${1:-world}` and `$#`, then `~/greet.sh Ada` and `~/greet.sh`;
  6. `exit-status`: `ls /nope; echo $?`, then `[ -f ~/shop/.env ]; echo $?`;
  7. `if`: an if on `[ -f /var/backups/shop-2026-11-01.sql.gz ]`;
  8. `for`: `for f in ~/shop/data/*.csv; do echo "$f: $(wc -l < "$f") lines"; done`;
  9. `set-e` (predict): a script with and without `set -e` around `ls /nope`. The options: which lines print.
  10. `while-read` (pattern): low stock from products.csv with `while IFS=, read -r …`.
- **Tasks:**
  - `greet`: script; paths ~/greet.sh; probes `~/greet.sh Ada` and `~/greet.sh`; solution `printf '#!/bin/bash\necho "Hello, ${1:-world}"\n' > ~/greet.sh && chmod +x ~/greet.sh`; starter `ls ~`;
  - `csv-loop`: output, the for loop counting lines; starter `wc -l ~/shop/data/*.csv`;
  - `backup-check`: output, a one-line `if [ -f … ]; then echo "backup found"; else echo "no backup"; fi`; starter `ls /var/backups`;
  - `exit-code`: output, `~/shop/scripts/backup.sh; echo $?` (pg_dump's or permission's real status); starter `~/shop/scripts/backup.sh`.
- [ ] Steps as in Task 8. Commit `feat(linux): lesson 17, bash scripting`.

### Task 10: Lesson 18, package managers

- **Walk (9 steps):**
  1. `packages` (concept);
  2. `not-installed`: `jq --version`, which gives command not found and the note;
  3. `needs-root` (watch-out): `apt install jq`, which hits the lock error;
  4. `update`: `sudo apt update`;
  5. `show`: `apt show jq`;
  6. `install` (predict): `sudo apt install -y jq`. The question: how many packages it installs. Options "1", "3", "all of jq's tools"; answer 1.
  7. `use-it`: `jq .version /srv/shop-api/package.json`, then `which jq`;
  8. `remove`: `sudo apt remove -y jq`, which leaves the libraries;
  9. `upgradable` (pattern): `apt list --upgradable`, then `sudo apt upgrade -y`.
- **Tasks:**
  - `install-tree`: files [/usr/bin/tree], `sudo apt install -y tree`; starter `apt install tree`;
  - `api-version`: output, `sudo apt install -y jq && jq -r .version /srv/shop-api/package.json`; starter `cat /srv/shop-api/package.json`;
  - `deps`: output, `sudo apt install -y jq && jq -r '.dependencies | keys[]' /srv/shop-api/package.json`; starter `sudo apt install -y jq`;
  - `cleanup`: files [/usr/lib/x86_64-linux-gnu/libjq.so.1.0.4], `sudo apt install -y jq && sudo apt remove -y jq && sudo apt autoremove -y`; starter `sudo apt install -y jq && sudo apt remove -y jq`.
- [ ] Steps as in Task 8. Commit `feat(linux): lesson 18, package managers`.

### Task 11: Smoke checks

- `linux_subject` should show "18 open now" and "18 of 20 open".
- New `linux_module5`:
  - lesson 16's `export` step shows `[hello]`;
  - lesson 17's `heredoc` step shows `> ` lines, then `Hello, dev`;
  - lesson 18's `install` step, once answered, shows `Setting up jq`;
  - on `/linux/environment`, `export SHOP_ENV=staging` solves task 2;
  - typing `cat > ~/x.sh <<'EOF'` in a task terminal shows the `> ` prompt, and Ctrl+C returns to `dev@shop-server:~$`.
- [ ] Run, then commit `test(web): smoke-check Linux lessons 16–18`.

## Closing checks

- `timeout 590 pnpm vitest run`. Expected: all pass.
- `pnpm -w run lint` and `pnpm typecheck`. Expected: clean.
- `(cd apps/web && timeout 580 npx next build)`. Expected: build passes.
- Smoke: `linux_subject linux_walkthrough linux_tasks linux_module1 linux_module2 linux_module3 linux_module4 linux_module5 api_subject sql_subject`. Expected: all ok.
