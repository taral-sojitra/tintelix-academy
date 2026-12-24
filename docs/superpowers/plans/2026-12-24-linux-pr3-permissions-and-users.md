# Linux PR 3: Permissions and users (lessons 6–8) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open lessons 6–8 of the Linux subject: users and groups (id, groups, getent, sudo), chmod, and chown/chgrp, with the kernel's permission rules for changing modes and owners.

**Architecture:** Mode and owner changes are new `FileSystem` operations with the kernel's rules (only the owner or root may chmod; only root may give a file away; an owner may move it only into one of their groups; chown clears setuid/setgid). `sudo` runs the rest of its line through the same command lookup as root (or `-u` user), with the user switched for that one command. chmod's mode word is compiled and applied the way gnulib's `mode_compile`/`mode_adjust` do, and its parts are labelled for the breakdown card (who, operation, permissions), as the LLD says.

**Tech Stack:** TypeScript 5.9, Zod 4, Vitest 5, Next.js 16, React 19, Python Playwright.

**Spec:** `docs/superpowers/specs/2026-12-24-linux-design.md`; HLD rows for lessons 6–8 ("Users and groups", "Permissions (chmod)": nine switches, `chmod 755` as bits adding to 7, 5, 5; "Ownership (chown)"); LLD: the breakdown labels "command, who, operation, permissions, file".

## Global Constraints

- PR 1 and PR 2's constraints hold: the machine, NOW, C.UTF-8, umask 0002 for dev and 0022 for root, 80 columns, out/err/note streams, GNU coreutils 9.4 / bash 5.2 / sudo 1.9.15 wording, captured from the real tools.
- Quoting as GNU does: `chmod: invalid mode: ‘999’`, `chmod: missing operand after ‘755’`, `chown: invalid user: ‘nosuch’`, `chown: invalid group: ‘nobody:nosuch’` use curly quotes; `chmod: changing permissions of 'X': Operation not permitted`, `chown: changing ownership of 'X': …`, `chgrp: changing group of 'X': …`, `chmod: cannot access 'X': …`, `id: 'nosuch': no such user` use straight ones.
- `-v` lines: `mode of 'f' changed from 0644 (rw-r--r--) to 0755 (rwxr-xr-x)`, `mode of 'f' retained as 0644 (rw-r--r--)`, `failed to change mode of …`; `changed ownership of 'f' from dev:dev to www-data:www-data`, `ownership of 'f' retained as www-data`, `changed group of 'f' from dev to adm`, `failed to change ownership of 'f' from root to dev`. `-c` prints only changes.
- dev may use sudo without a password, as cloud images set up their first user: `/etc/sudoers.d/90-cloud-init-users` (0440 root root) says `dev ALL=(ALL) NOPASSWD:ALL`. `/usr/bin/sudo` is `-rwsr-xr-x`.
- Lessons: ids `linux-<slug>`; walks of 6–12 steps with a predict and a watch-out; 3–5 tasks; the solution passes after the starter; no walk step passes a task; output tasks reading `~/shop/data` accept relative paths.

## Review Focus

1. `sudo` with a redirect (`sudo echo x > /etc/hosts`) fails as dev, because the shell opens the file first; `sudo cd` is "command not found"; `sudo` leaves the shell as dev afterwards, even after an error. (Task 3)
2. Symbolic modes without a who (`+w`, `-w`, `=x`) follow the umask, and `-w` on a file others may write prints GNU's "new permissions are …, not …" and exits 1. (Task 4)
3. A directory keeps setuid/setgid through `chmod 755` (fewer than five digits) and loses them through `chmod 00755`. (Task 4)
4. chown by root clears setuid on an executable; chgrp by an owner into a group they're not in, or by a non-owner, is refused with a note naming their groups. (Tasks 1, 5)
5. `ls -l` in a folder dev may read but not enter prints GNU's question-mark rows and an error per entry. (Task 6)

---

### Task 1: Mode and owner changes in the file system, their notes, and the checker's special bits

**Files:** Modify `packages/shell/src/fs.ts`, `users.ts`, `check.ts` (+ their tests).

**Interfaces:**
- `FileSystem.chmod(abs, who, mode): Done` — follows links; EPERM (`need: "chmod"`) unless root or owner; a non-root caller's setgid is dropped silently when the file's group isn't one of theirs; logs `modified`; leaves mtime.
- `FileSystem.chown(abs, who, uid: number | null, gid: number | null): Done` — follows links; root may do anything; otherwise EPERM with `need: "chown"` (a new owner, or not the owner) or `need: "chgrp"` (a group the owner isn't in); clears 04000 on a file with any x bit and 02000 on one with group x; logs `modified`.
- `explainDenial` for the new needs: chmod → "{path} belongs to {owner}: only its owner or root may change its permissions, and you are {me}."; chown → "Only root may give a file to another user, and you are {me}; sudo chown runs it as root." (or the chmod-style sentence with "its owner" when not the owner); chgrp → "You may move your own file only into a group you're in ({groups}); {group} isn't one of them."
- `checkShellTask` names special bits that differ: "~/x still has the setuid bit." / "~/x doesn't have the sticky bit yet." (fixes the PR 1 latent `sentence("")`).
- [ ] Steps: failing tests in fs.test.ts (owner/root/other for chmod; give-away, own-group, other-group, non-owner for chown; suid clearing; setgid drop) and check.test.ts (special bits only) → FAIL → implement → PASS → commit `feat(shell): chmod and chown in the file system, with their notes`.

### Task 2: id, groups, getent

**Files:** Create `packages/shell/src/commands/accounts.ts` (+ test); modify `commands/index.ts`, `machine.ts` (programs: id 39432, groups 35336, getent 39648).

**Interfaces:** `id [-u|-g|-G] [-n] [user]` (default `uid=1000(dev) gid=1000(dev) groups=1000(dev),4(adm),27(sudo)`; `-n` alone: `id: cannot print only names or real IDs in default format`); `groups [user…]` (`dev adm sudo`; with a name `www-data : www-data`); `getent passwd|group [key…]` (key a name or number; a missing key exits 2 silently; `Unknown database: X` + "Try `getent --help' or `getent --usage' for more information." exit 1).
- [ ] Steps: tests with the captured outputs → FAIL → implement → PASS → commit `feat(shell): id, groups and getent`.

### Task 3: sudo

**Files:** Create `packages/shell/src/commands/sudo.ts` (+ test); modify `shell.ts` (`runAs(user, argv, ctx): number`, explainLine labels the wrapped command with its own spec), `commands/types.ts` (`wraps?: true`), `machine.ts` (sudoers.d file, sudo 0o4755 282032).

**Interfaces:** `sudo [-u user] command [args…]`: looks the command up in secure_path only (`/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin`), never a builtin (`sudo: cd: command not found`, exit 1); unknown user → `sudo: unknown user nosuch` + `sudo: error initializing audit plugin sudoers_audit`, exit 1; no command → sudo's usage text, exit 1; a user not in group sudo → `{user} is not in the sudoers file.`, exit 1. The first sudo of a shell adds a note: "sudo ran this as root without asking for a password: /etc/sudoers.d/90-cloud-init-users lets dev do that, as cloud images set up their first user." The user is restored in a `finally`.
- [ ] Steps: tests for Review Focus 1, `sudo cat /etc/shadow`, `sudo -u www-data id`, `sudo whoami`, files made by sudo (root:root, 0644), the breakdown of `sudo chmod 600 f` → FAIL → implement → PASS → commit `feat(shell): sudo`.

### Task 4: chmod

**Files:** Create `packages/shell/src/mode.ts` (+ test) and `packages/shell/src/commands/perms.ts` (+ test); modify `args.ts` (`operand.split?: (word, index) => Part[] | null`), `commands/index.ts`, `machine.ts` (chmod 55816).

**Interfaces:**
- `compileMode(text): Change[] | null` and `adjustMode(old, isDir, umask, changes): number` — gnulib's rules: who letters set `affected` (u: 04700, g: 02070, o: 01007, a/none); perms r w x X s t and u/g/o copies; omitted who → the umask limits the value; `=` preserves unaffected bits; numeric modes are `=` with `mentioned` including setuid/setgid only for 5+ digits or when set, so directories keep them otherwise; invalid → null.
- `chmod [-R] [-v|-c] MODE FILE…`: messages as in Global Constraints; the surprise warning `chmod: g: new permissions are r--r--rw-, not r--r--r--` (exit 1) when the umask kept a bit the who-less mode meant to change; `-R` preorder, not following links inside.
- `modeParts(word): Part[]` labels a symbolic mode as who / operation / permissions (and "," as "and") and a numeric one digit by digit ("7: owner can read, write and run (4+2+1)").
- [ ] Steps: mode.test.ts with the captured cases (`+w`, `-w`, `=x`, `g=u`, `u=rw,go=`, `4755`, `1777`, dir `2755` → `755` keeps s, `00755` clears) → perms tests for messages, `-v`, `-c`, `-R`, EPERM note, missing operand → FAIL → implement → PASS → commit `feat(shell): chmod, with its mode labelled part by part`.

### Task 5: chown and chgrp

**Files:** Modify `packages/shell/src/commands/perms.ts` (+ test), `machine.ts` (chown 59912, chgrp 59912).

**Interfaces:** `chown [-R] [-v|-c] OWNER[:[GROUP]] FILE…`, `chown :GROUP …`, `chgrp [-R] [-v|-c] GROUP FILE…`; names or numbers; `user:` means the user's login group; messages and `-v` shapes as in Global Constraints; `-R` postorder (children first), as GNU.
- [ ] Steps: tests (dev refused with notes; `sudo chown www-data:www-data`; `chgrp adm` by dev; `chgrp www-data` refused; invalid user/group; `-v` shapes; `-R`; suid cleared) → FAIL → implement → PASS → commit `feat(shell): chown and chgrp`.

### Task 6: ls in a folder you can't enter, and scripts with an x bit

**Files:** Modify `packages/shell/src/commands/ls.ts` (+ test), `shell.ts` (+ test).

**Interfaces:** `ls -l` of a folder dev may read but not search: an error `ls: cannot access 'd/f': Permission denied` per entry, `total 0`, rows `-????????? ? ? ? ?            ? f` (type from the entry), exit 1. Running a file that starts with `#!` and has an x bit: bash's line stays, plus a note that scripts run from the Bash scripting lesson on.
- [ ] Steps: failing tests → implement → PASS → commit `feat(shell): ls in a folder you can't enter; a note for scripts`.

### Task 7: Lesson 6, users and groups

Walk (9): `accounts` concept; `who-am-i` command `whoami` / `id`; `passwd-line` command `getent passwd www-data`; `my-groups` command `getent group adm` / `groups`; `group-read` predict `cat /var/log/shop/error.log` (options: "Yes, through the adm group", "No: only www-data may read it", "Only with sudo"; answer 0); `shadow` command `cat /etc/shadow` (denied, with the note); `sudo` command `sudo cat /etc/shadow`; `sudo-redirect` watch-out `sudo echo "127.0.0.1 shop.local" >> /etc/hosts`; `as-www` pattern `sudo -u www-data id`. Tasks: `group-names` (output `groups`, starter `whoami`), `www-uid` (output `id -u www-data`, starter `id www-data`), `last-shadow` (output `sudo tail -n 1 /etc/shadow`, starter `tail -n 1 /etc/shadow`), `root-lock` (files `/opt/shop.lock`, `sudo touch /opt/shop.lock`, starter `touch /opt/shop.lock`).
- [ ] Steps: content check fails → write and register → mutation check → commit `feat(linux): lesson 6, users and groups`.

### Task 8: Lesson 7, chmod

Walk (8): `nine-switches` concept; `read-mode` command `ls -l ~/shop/.env`; `take-away` command `chmod go-r ~/shop/.env` / `ls -l ~/shop/.env`; `numbers` command `chmod -v 600 ~/shop/.env`; `folder-750` predict `chmod 750 ~/shop/scripts` / `ls -ld ~/shop/scripts` (options `drwxr-x---`, `drwxrwx---`, `drwx------`; answer 0); `run-bit` command `~/shop/scripts/backup.sh` / `chmod u+x …` / `ls -l …`; `folder-x` watch-out `chmod -x ~/shop/data` / `cd ~/shop/data`; `letters` pattern `chmod u=rwx,g=rx,o= ~/shop/scripts/backup.sh` / `ls -l …`. Tasks: `customers-group` (files, `chmod 640 ~/shop/data/customers.csv`), `readme-read-only` (files, `chmod a-w ~/shop/README.md`), `lock-data` (files, `chmod 700 ~/shop/data`), `script-for-all` (files, `chmod a+x ~/shop/scripts/backup.sh`).
- [ ] Steps as Task 7; commit `feat(linux): lesson 7, chmod`.

### Task 9: Lesson 8, chown

Seed `/var/www/html` (root, 0755) with `index.html` (0644). Walk (8): `whose` concept; `service-files` command `ls -l /var/log/shop`; `made-by-root` command `sudo mkdir /var/www/uploads` / `ls -ld /var/www/uploads`; `who-writes` predict `sudo mkdir /var/www/uploads` / `touch /var/www/uploads/test.txt` (options: "dev: dev made it", "Only root, its owner", "Anyone in group sudo"; answer 1); `give-away` command `sudo mkdir …` / `sudo chown www-data:www-data /var/www/uploads` / `ls -ld …`; `own-group` command `chgrp adm ~/shop/data/orders.csv` / `ls -l …`; `not-yours` watch-out `chown www-data ~/shop/README.md`; `whole-tree` pattern `sudo mkdir -p /var/www/uploads/2026` / `sudo chown -Rv www-data: /var/www/uploads`. Tasks: `give-html` (files `/var/www/html`), `customers-adm` (files, `chgrp adm ~/shop/data/customers.csv`), `scripts-adm` (files, `chgrp -R adm ~/shop/scripts`), `readme-to-www` (files, `sudo chown www-data:www-data ~/shop/README.md`).
- [ ] Steps as Task 7; commit `feat(linux): lesson 8, chown`.

### Task 10: Smoke checks

`linux_subject` → "8 open now" / "8 of 20 open"; `linux_module2`: lesson 6's `sudo` step prints the shadow file; lesson 7's `take-away` breakdown shows who `go`, operation `-`, permissions `r`; lesson 8's `not-yours` step shows the refusal and its note; on `/linux/chmod` task 1 is solved by `chmod 640 ~/shop/data/customers.csv`.
- [ ] Run → commit `test(web): smoke-check Linux lessons 6–8`.

## Closing checks

- `timeout 590 pnpm vitest run`, `pnpm -w run lint`, `pnpm typecheck`, `(cd apps/web && npx next build)` — all pass.
- Smoke: `linux_subject linux_walkthrough linux_tasks linux_module1 linux_module2 api_subject sql_subject` — all `ok`.
