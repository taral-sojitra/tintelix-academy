# Linux subject: design

The approved plan lives in two Claude Docs: the HLD's "Linux: 20 lessons in 6 modules" and the LLD's note on the shell ("a tokenizer (quotes, |, >, >>, 2>, &&), a registry of about 40 commands, and an in-memory file system … Permission checks are real … An unknown command answers that it isn't in this practice shell and lists the ones that are … Each command's parser also labels its own arguments"). Taral approved the shape below on 24 December 2026. This note pins what the code follows and the calls made when the build started.

## Intent

Teach Linux the way SQL and APIs are taught: people learn by typing real commands, and every claim in a lesson matches what the practice shell prints. Each of the 20 lessons opens with a guided walkthrough (6 to 12 steps), then 3 to 5 tasks solved in a practice terminal in the browser. No server, no account, no download beyond the page: the shell is a simulation that runs in the page, so every learner sees the same result.

## Goals, non-goals, anti-goals

- **Goals.** Real command lines with GNU-faithful output; real permissions, so `cat /etc/shadow` as `dev` really fails; a live file view that always matches what `ls -l` would print; a breakdown card drawn from the same parser that runs the command; the same shop data as SQL and APIs (customers, products and orders as CSV files in `~/shop/data`); results never typed by hand, checked by content tests.
- **Non-goals.** A real Linux, real networking, real processes, an editor like vim or nano, or interactive full-screen programs. Things a browser can't do are simulated deterministically when their lesson arrives: processes and signals, systemd and its journal, a clock moved by `sleep` so cron fires, `apt` with a small repository, `ssh` to a second machine, `curl` against the APIs subject's shop, fixed numbers for `ping` and `ss`. `less` is a basic pager and `top` prints one snapshot.
- **Anti-goals.** A lesson whose text says one output and the shell prints another. Output formats that differ from GNU's for the same files (column widths, `ls -l` dates, error wording). A checker so strict that an equivalent command fails, or so loose that a wrong one passes. Anything that slows the rest of the site.

## Approaches considered

1. **A simulated shell in TypeScript (chosen).** The HLD's proposal and the LLD's design: a tokenizer, a command registry and an in-memory file system, pure TypeScript shared by Node tests and the page. Deterministic, tiny, and the file view and breakdown card can read its state directly.
2. **A full Linux in the browser through an emulator** (v86 and a disk image). Real behaviour, but tens of megabytes to download, a boot wait, results that differ between learners, and no hooks for the file view, the breakdown card or explained errors.
3. **A real shell on a server.** Needs accounts, sandboxing and servers per learner; against the site's static-first design.

## The design

### The practice machine (`packages/shell`)

- Pure TypeScript, no DOM. `createShell(options?)` gives a fresh, deterministic machine: host `shop-server`, logged in as `dev` (uid 1000, groups `dev` and `sudo`), working directory `/home/dev`, a fixed clock (2026-11-01 10:00:00 UTC, the same instant as the API shop), and an 80-column terminal.
- The file system is a tree of nodes, each with a kind (file, directory, symlink), mode bits, owner, group, modification time and content. Users and groups live in `/etc/passwd` and `/etc/group` as real files, so `cat /etc/passwd` shows the truth. Directory sizes are 4096; file sizes are their UTF-8 byte length.
- Permission checks are real: reading needs `r`, writing needs `w`, entering a directory needs `x` on every directory on the way, creating or deleting needs `w` and `x` on the parent, and root passes every check. A refusal prints the real message (`cat: /etc/shadow: Permission denied`) and then a note explaining it ("/etc/shadow is -rw-r----- root shadow: reading it needs root or group shadow, and you are dev.").
- The machine's files come from the shared shop seed: `~/shop/data/{customers,products,orders}.csv`, the shop API's `access.log` and `error.log` in `/var/log/shop`, `~/shop/.env` with made-up secrets, `~/shop/scripts/backup.sh`, and a standard tree from `/` (`bin`, `etc`, `home`, `root`, `tmp`, `usr`, `var` and the rest).

### Command lines

- The tokenizer handles quotes (`'…'`, `"…"`, backslash), `~`, `$VAR`, `${VAR}` and `$?`, and the operators `|`, `>`, `>>`, `<`, `2>`, `2>>`, `2>&1`, `&&`, `||` and `;`. Globs, command substitution and the rest arrive with the lessons that teach them.
- Each command is a registry entry with an option spec. One argument parser turns the spec and the words into flags and operands for the command, and into labelled parts for the breakdown card, so the card can't disagree with what runs.
- Output follows GNU coreutils and bash: `ls` lays names out in columns the way GNU does for an 80-column terminal, one per line when piped; `ls -l` prints `total`, mode, links, owner, group, size and GNU's date format; errors use the real wording. While building, each new command's output is compared with the real command on Linux.
- An unknown command prints bash's `bash: vim: command not found` and a note listing the commands this practice shell has. Notes are a third kind of output beside stdout and stderr: the terminal shows them muted, and checks ignore them.

### Walkthrough

Each step runs its command lines in a fresh machine and shows three panels: **Terminal** (each prompt, command and output), **Files** (the tree from `/` down to where the step ends, the current folder's entries with their `ls -l` columns, and what the step created, changed or removed marked), and **Breakdown** (the last command split into its labelled parts). Concept steps show the Files panel only. A prediction covers Terminal and Files until answered. Tags: concept, command, predict, watch-out, pattern.

### Tasks and the checker

The task's terminal opens with its starter typed at the prompt; Enter runs it. The machine keeps its state as the learner works, and **Reset** starts it over. After every command line, the learner's machine is compared with a fresh machine that ran the solution, by the task's kind:

1. **Output.** The last command's standard output equals the solution's. Shown as a line diff ("Should print" / "Printed").
2. **Files.** The task's paths end the same as the solution's: existence, kind, mode, owner, group and contents. The first difference is said plainly: "group can still read ~/shop/.env", "~/shop/archive doesn't exist yet", "~/notes.txt belongs to dev; it should belong to www-data".
3. **Folder.** The working directory is the solution's, without naming it.

Starters and solutions are one command line each (`&&` or `;` joins steps). Hint is there from the start; Show solution unlocks after the first command, and "Put it in the terminal" types it at the prompt.

### Content checks

Every step runs in Node and must match its `expect` (exit status, the last command's exact output or phrases it contains, the working directory). Every starter runs and doesn't pass; every solution passes; no walkthrough step's commands pass a task.

## Build order

Seven pull requests: (1) the shell engine, the terminal, file view, breakdown, walkthrough and task UI, the 20-lesson listing and lesson 1; then one per module: Getting around (2–5), Permissions and users (6–8), Finding and combining (9–11), Processes (12–15), Shell environment (16–18), Remote and network (19–20). Each lands with its content checks green and gets the same review and fix pass as the APIs modules.

## Calls made at the start of the build

- **The machine is the shop's server.** Host `shop-server`, user `dev`, home `/home/dev`, prompt `dev@shop-server:~$`. Most lessons are about the server the shop runs on; the SSH lesson starts on a second machine, `laptop`. Cost if wrong: prompts and paths in the lessons.
- **Tasks compare with the solution's machine** rather than listing expected values (the LLD's `expect: ShellCheck[]`), as SQL and API tasks compare with the solution's result. Less to write by hand, and a lesson can't drift from the shell. A task names its kind (output, files with their paths, or folder). Cost if wrong: a task needing a check the solution can't express gets an `expect` field later.
- **Checking after every command**, as the HLD's "each run is checked at once" asks, with Reset to start over. Cost if wrong: feedback that updates while the learner explores.
- **Notes as a third output stream** carry explanations ("why permission denied", "what this shell has") without changing stdout and stderr, which tasks and pipes see exactly as bash would.
- **A fixed 80-column terminal**, so `ls` columns are the same for every learner and in tests.
- **Ids are `linux-<slug>`**, pages at `/linux/<slug>`, the HLD's example being `/linux/chmod`.
- **Features arrive with the first lesson that uses them**, as in SQL and APIs: PR 1's shell has the command line, the file system with permissions, and `pwd`, `cd`, `ls`, `cat`, `echo`, `which`, `whoami`, `hostname`, `help` and `clear`.
