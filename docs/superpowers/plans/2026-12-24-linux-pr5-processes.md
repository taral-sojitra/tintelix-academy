# Linux PR 5: Processes (lessons 12–15) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open lessons 12–15 of the Linux subject: processes (ps, top), kill and signals, systemd and services, and cron. The practice machine gains a process table, signals, systemd units with a journal, a clock that `sleep` moves, cron firing as the clock passes, and enough script running for the nightly backup to run.

**Architecture:**
- **Process table.** The shell holds the table, seeded with an Ubuntu 24.04 cloud VM's processes plus `python3 /opt/shop/export.py`, a runaway at 99.7% CPU. ps, pgrep, pkill and top read the table. kill delivers a signal, and each process reacts by its kind.
- **systemd.** A small registry of units owns some of those processes. Each unit has a state and a restart policy, and writes to an in-memory journal; systemctl and journalctl read the registry and the journal.
- **Clock and cron.** `Shell.advance(seconds)` moves the clock. Every minute passed fires matching cron entries, in order, through a child shell that runs as `/bin/sh` with cron's environment. A due systemd restart fires at the next command line.
- **Scripts.** A file with a `#!` line runs line by line in a child shell, with `set -e`, `$(…)` and `bash`-style "line N" errors. That lets `backup.sh` really run `pg_dump shop | gzip > /var/backups/shop-$(date +%F).sql.gz`.

**Tech Stack:** TypeScript 5.9, Zod 4, Vitest 5, Next.js 16, React 19, Python Playwright.

**Spec:**
- The design: `docs/superpowers/specs/2026-12-24-linux-design.md`. Its non-goals: "processes and signals, systemd and its journal, a clock moved by `sleep` so cron fires … `top` prints one snapshot".
- The HLD rows:
  - processes: "an id, a parent and a share of CPU and memory; top sorts them by CPU";
  - signals: "SIGTERM asks a process to tidy up and exit; SIGKILL stops it at once with no tidying; Ctrl+C sends SIGINT";
  - systemd: "starts at boot, restarts after a crash and writes to the journal; systemctl starts, stops and checks it";
  - cron: "five fields … the shop's backup fires every night at 2:00 as the clock passes".

## Global Constraints

### Holding over from PRs 1–4

- PR 1–4 constraints hold: the machine, NOW = 2026-11-01 10:00:00 UTC, C.UTF-8 byte order, umasks, 80 columns, out/err/note/match, and walk order by name.
- Wording follows the tools on Ubuntu 24.04: procps-ng 4.0.4, bash 5.2, dash, coreutils 9.4, cron 3.0pl1 and systemd 255. Every format below that is marked as captured came from the real tool here. ps and top were captured with pid_max 4194304, Ubuntu's value.

### The machine

- **Boot and hardware.** Booted Sun 2026-11-01 06:12:00 UTC. 2 CPUs, 1967.8 MiB of memory, no swap. dev logged in over SSH at 09:55 on pts/0.
- **PIDs.**
  - The next new PID is 2041. A process that persists (a restarted service, a script or a cron job) takes the next PID.
  - `ps` shows itself with the next PID without taking it, so ps output doesn't depend on how many commands ran before.
  - In a pipeline, ps sees the pipeline's other members with the following PIDs. `ps aux | grep x` lists `grep --color=auto x`, because of the alias.
- **Seeded processes:**
  - systemd (1, "/sbin/init");
  - kernel threads [kthreadd] 2, [ksoftirqd/0] 14 and [rcu_preempt] 15;
  - systemd-journald 312 and cron 548 ("/usr/sbin/cron -f -P");
  - sshd 601 ("sshd: /usr/sbin/sshd -D [listener] 0 of 10-100 startups");
  - postgres 640 and its five background workers 653–658;
  - nginx master 701 (root) and workers 702 and 703 (www-data);
  - node 812 (www-data, "/usr/bin/node /srv/shop-api/server.js");
  - dev's SSH session, 1402 "sshd: dev [priv]" and 1466 "sshd: dev@pts/0";
  - dev's shell, 1467 "-bash" on pts/0;
  - export.py, 1488 (dev, "python3 /opt/shop/export.py", started 09:40, ppid 1, state R, 99.7% CPU). It holds `/tmp/export.lock`.
- **CPU time.** A process's CPU time grows with the clock at its CPU share. ps aux's %CPU is CPU time divided by elapsed time, and %MEM is RSS over 1967.8 MiB.

### Signals

- **Who may signal whom.** A user may signal their own processes; root may signal any. A refusal prints `bash: kill: (812) - Operation not permitted` (captured), with a note naming the owner.
- **Kernel threads and PID 1** ignore every signal.
- **dev's interactive bash** ignores TERM and INT. KILL or HUP to it doesn't end the practice session; a note says the connection would close.
- **export.py:**
  - TERM, INT and HUP remove `/tmp/export.lock`, then it exits;
  - KILL exits and leaves the lock;
  - STOP sets state T and CONT resumes it.
- **nginx:**
  - HUP to the master replaces both workers with new PIDs;
  - a killed worker is replaced by the master;
  - TERM, INT or KILL to the master ends all three.
- **node and postgres** exit on TERM, INT, HUP and KILL.
- **systemd's response.** When a unit's main process dies, systemd ends the rest of the unit. TERM, INT, HUP and PIPE count as clean; any other signal is a failure. `Restart=on-failure` restarts only after a failure, RestartSec later.

### Messages

- **bash's kill builtin** (captured):
  - `bash: kill: (999999) - No such process`;
  - `bash: kill: abc: arguments must be process or job IDs`;
  - `bash: kill: FOO: invalid signal specification`;
  - `bash: kill: %1: no such job`;
  - with no arguments, `kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]` (exit 2);
  - `kill -l` prints bash's five-column table.
- **sudo kill** runs /usr/bin/kill, which says `kill: (812): No such process`.
- **pgrep and pkill** (captured):
  - `pgrep: no matching criteria specified` and ``Try `pgrep --help' for more information.`` (exit 2);
  - exit 1 when nothing matches;
  - `pkill: killing pid 812 failed: Operation not permitted`;
  - `pkill -e` prints `python3 killed (pid 1488)`.
- **sleep and date** (captured):
  - `sleep: missing operand`;
  - `sleep: invalid time interval ‘x’` with the Try line;
  - `date` prints `Sun Nov  1 10:00:00 UTC 2026`;
  - `date nope` prints `date: invalid date ‘nope’`.
- **crontab** (captured):
  - `no crontab for dev` (exit 1);
  - `"-":0: bad minute` then `errors in crontab file, can't install.`;
  - `nope: No such file or directory`.
- **dash under cron** (captured):
  - `/bin/sh: 1: X: Permission denied` (126);
  - `/bin/sh: 1: X: not found` (127);
  - `/bin/sh: 1: cannot create F: Permission denied`.
- **In a script** (captured): `/home/dev/shop/scripts/backup.sh: line 4: pg_dump: command not found`.
- **systemctl** (systemd 255):
  - `Unit nope.service could not be found.` (exit 4);
  - for a non-root user starting, stopping, restarting, enabling or disabling, `Failed to restart shop-api.service: Interactive authentication required.` and `See system logs and 'systemctl status shop-api.service' for details.`, plus a note that a real terminal asks for dev's password first;
  - enable (captured format): `Created symlink /etc/systemd/system/multi-user.target.wants/shop-api.service → /etc/systemd/system/shop-api.service.`;
  - disable (captured format): `Removed "/etc/systemd/system/multi-user.target.wants/shop-api.service".`.

### Time and the checker

- **The clock** moves only through `sleep` and through events due within 5 seconds. Those fire at the start of the next command line, which runs one second after them.
- **Cron jobs** run at the minute, with seconds :00, as the entry's user: cwd HOME, PATH=/usr/bin:/bin, SHELL=/bin/sh. If a job prints anything, its output is discarded and the journal says `(CRON) info (No MTA installed, discarding output)`.
- **The "processes" check** compares which processes run, by user, command line and state class, and whether each is an original one (the same PID with the same command as in a fresh machine). It also compares units' active and enabled states. It never compares PIDs.

### Lessons

- Walks have 6–12 steps, with a predict and a watch-out. Each lesson has 3–5 tasks.
- The solution passes after its starter, no walk step passes a task, and a root shell doesn't pass a files task.
- Relative `~/shop/data` answers, and `~/` paths spelled from the home folder, pass output tasks.

## Review Focus

1. **ps at a terminal truncates each line to 80 columns, but a pipe gets full lines.** In `ps aux | grep python3`, the grep finds itself. `ps` with no options shows only the terminal's own processes. (Task 2)
2. **Signals respect owners.** dev's kill on www-data's or root's process fails with the real message and a note. `sudo kill` works through /usr/bin/kill, and PID 1, kernel threads and the login shell's TERM change nothing. (Task 3)
3. **TERM and KILL differ.** TERM lets export.py remove its lock and KILL leaves it. systemd restarts shop-api after `kill -9`, not after a plain `kill` or `systemctl stop`, and the restart's journal lines and new Main PID match. (Tasks 3, 4)
4. **The clock and cron.**
   - `sleep 16h` crosses 02:00, so the backup fires once, and the hourly line fires at :17 every hour, in time order.
   - A job's effects carry that minute's time.
   - A failing job leaves only the CMD and No MTA lines. With backup.sh made executable, root's run writes `/var/backups/shop-2026-11-02.sql.gz`.

   (Tasks 1, 5, 7)
5. **Process tasks compare meaning, not numbers.** The checker ignores PIDs, counts a restarted process as new, and a starter that only looks never passes. (Task 8)

---

### Task 1: The clock, `date` and `sleep`

**Files:**
- Create `packages/shell/src/commands/time.ts` and its test.
- Modify `shell.ts` to add `advance(seconds: number): void` (public), an event queue `schedule(at: number, fire: () => void)`, and running due-soon events at the start of `run()`.
- Modify `machine.ts`: date 109064, sleep 35336.

**Interfaces:**
- `date [-u] [-R] [-I] [+FORMAT] [-d @N]`: the default format, plus `%Y %m %d %H %M %S %F %T %a %A %b %B %e %j %s %Z %z %u %D %R %y %I %p %%`. An unknown `%X` prints as typed.
- `sleep N[smhd]…`: sums its operands and advances the clock.
- `Shell.now` stays the clock everything reads.

- [ ] Steps: tests (captured formats; `sleep 16h; date` → `Mon Nov  2 02:00:00 UTC 2026`; an event scheduled 2 s ahead fires at the next command line, with the clock one second past it) → FAIL → implement → PASS → commit `feat(shell): the clock, date and sleep`.

### Task 2: The process table, ps, pgrep and top

**Files:**
- Create `packages/shell/src/procs.ts`. It holds the `Proc` type, the seed, CPU time, signal reactions and `nextPid`.
- Create `packages/shell/src/commands/ps.ts` and its test.
- Modify `shell.ts`: a `procs` table, plus `pipeline` (the line's other argv lists with PIDs) on the context.
- Modify `machine.ts`: the programs ps 146424, top 134864, pgrep 35296 and pkill (a link to pgrep); `/opt/shop/export.py`; `/tmp/export.lock`; and `/srv/shop-api/server.js`.

**Interfaces:**
- **Proc:** `{ pid, ppid, uid, args, comm, tty, stat, start, cpuBase, share, vsz, rss, shr, nice, unit? }`.
- **ps:**
  - BSD `aux`/`ax`/`a`/`u`/`x`, and UNIX `-e -f -u U -p P -C NAME -o FMT --sort=[+-]KEY`.
  - `-o` keys: `pid ppid user uid stat %cpu %mem vsz rss tty start stime time etime comm cmd args`. A trailing `=` drops the header.
  - Columns as captured:
    - `USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND`;
    - `UID          PID    PPID  C STIME TTY          TIME CMD`;
    - `    PID TTY          TIME CMD`.
  - START shows HH:MM within 24 hours, and MonDD before that.
  - At a terminal ps truncates to 80 columns; in a pipe it doesn't.
- **pgrep:** `[-l -a -f -x -c] [-u U] PATTERN` (an extended regex on comm, or on args with -f).
- **top:**
  - With no options, it prints one 24-row screen: the five summary lines, a blank line, the header and 17 processes. It sorts by %CPU, then by PID. A COMMAND too long is cut with `+`, and lines are 79 columns at most. A note says top would redraw until q.
  - `top -b -n 1` prints every process.
  - `-u U` and `-o FIELD` are supported.
  - The summary lines follow the captured layout, computed from the table.

- [ ] Steps: tests (the captured column layouts; plain `ps` → 1467 bash and 2041 ps; `ps aux` at a terminal is 80 columns, piped it's full; `ps aux | grep python3` lists the grep; `pgrep -f server.js` → 812; `top` lists export.py first) → FAIL → implement → PASS → commit `feat(shell): processes, ps, pgrep and top`.

### Task 3: Signals, kill and pkill

**Files:**
- Create `packages/shell/src/commands/kill.ts` and its test. It holds the builtin `kill`, the program `/usr/bin/kill` (size 22912) and `pkill`.
- Modify `procs.ts` (reactions) and `users.ts` (the refusal's note).

**Interfaces:**
- `kill [-SIG | -s SIG | -n N] PID…` and `kill -l [SIG]`.
- The reactions in Global Constraints. `Shell.signal(pid, sig, by): "ok" | "ESRCH" | "EPERM"`.
- `pkill [-SIG] [-e] [-f] [-x] [-u U] PATTERN`.

- [ ] Steps: tests (Review Focus 2 and 3; `kill 1488` removes the lock and `kill -9 1488` keeps it; STOP/CONT show T; `sudo kill -HUP 701` gives new worker PIDs 2041 and 2042) → FAIL → implement → PASS → commit `feat(shell): kill, pkill and how processes take signals`.

### Task 4: systemd, systemctl and journalctl

**Files:**
- Create `packages/shell/src/systemd.ts`. It holds the units, the journal and `journal(unit, ident, pid, msg, at?)`.
- Create `packages/shell/src/commands/systemd.ts` and its test.
- Modify `machine.ts`:
  - `/etc/systemd/system/shop-api.service` (`User=www-data`, `ExecStart=/usr/bin/node /srv/shop-api/server.js`, `Restart=on-failure`, `RestartSec=2`), and its `multi-user.target.wants` link;
  - systemctl 1501304 and journalctl 80800.

**Interfaces:**
- **Units:** shop-api, nginx, cron, ssh, postgresql@16-main and systemd-journald, each `{ name, description, path, main?, pids, active, enabled, since, restart?, restartSec? }`.
- **systemctl:** `status`, `start`, `stop`, `restart`, `enable`, `disable`, `is-active`, `is-enabled` and `cat`.
  - `status` uses systemd 255's layout (● or ○, Loaded, Active with "since …; 3h 47min ago", Main PID, Tasks, Memory, CPU, CGroup tree), then the unit's last 10 journal lines. Exit 0, 3 or 4.
- **journalctl:** `-u UNIT -n N -r -f -p PRIO --since WHEN --no-pager`. Lines read `Nov 01 06:12:04 shop-server node[812]: shop-api listening on 127.0.0.1:3000`, and `-- No entries --` when there are none.
  - dev is in adm, so dev may read the journal.
  - `-f` prints the last lines and a note.
  - At a terminal, output longer than a screen opens the pager.
- **The seed journal (boot lines):**
  - the units starting;
  - node's listening line;
  - the hourly cron runs at 07:17, 08:17 and 09:17, each with its pam_unix session opened and closed, and its CMD.

- [ ] Steps: tests (`systemctl status shop-api` header lines; a non-root restart refused; `sudo systemctl restart shop-api` gives Main PID 2041 with stop and start journal lines; `sudo kill -9 812` then `systemctl status shop-api` is active with Main PID 2041, and its journal has `Main process exited, code=killed, status=9/KILL`, `Failed with result 'signal'.` and `Scheduled restart job, restart counter is at 1.`; `sudo kill 812` leaves it inactive; disable and enable print the captured lines and change the link) → FAIL → implement → PASS → commit `feat(shell): systemd units, systemctl and journalctl`.

### Task 5: Scripts and `$(…)`

**Files:**
- Modify `parse.ts`: a `sub` word part for `$(…)`, unquoted and inside double quotes, one level.
- Create `packages/shell/src/script.ts` and its test.
- Modify `shell.ts`:
  - exec of a `#!` file with x runs it;
  - `bash FILE` and `sh FILE` run it;
  - error prefixes come from a context: interactive `bash: `, in a script `FILE: line N: `, and under cron `/bin/sh: 1: ` with dash's words.

**Interfaces:**
- `runScript(path, ctx, as?)`:
  - skips blanks and comments;
  - honours `set -e` and `set +e`;
  - a line it can't run (if, for, while, functions or assignments) stops with a note that scripts with those come in the Bash scripting lesson.
- A pipeline's status is its last command's.

- [ ] Steps: tests (`echo "$(date +%F)"` → 2026-11-01; a script with `set -e` stops at a failing line; error prefixes as captured; `sh -c` style errors under cron) → FAIL → implement → PASS → commit `feat(shell): scripts and command substitution`.

### Task 6: pg_dump, gzip and run-parts

**Files:**
- Create `packages/shell/src/commands/backup.ts` and its test.
- Modify `machine.ts`: gzip 93424, run-parts 27464, and pg_dump (a link to `../share/postgresql-common/pg_wrapper`); add `/etc/cron.hourly` and `/etc/cron.d/shop-backup` (`0 2 * * * root /home/dev/shop/scripts/backup.sh`); and the group `crontab`.

**Interfaces:**
- **pg_dump.** `pg_dump [DB]` prints a plain dump of shop's three tables from the CSV seed, in PostgreSQL 16's layout: a header, SETs, CREATE TABLEs, COPY … FROM stdin, `\.` and a footer.
  - It works for root, dev and postgres. Others get `pg_dump: error: connection to server on socket "/var/run/postgresql/.s.PGSQL.5432" failed: FATAL:  role "X" does not exist`.
- **gzip.** `gzip` with no file compresses stdin to stdout as a deterministic gzip-looking byte string, about 27% of the input's size. `gzip FILE` replaces the file with `FILE.gz`.
- **run-parts.** `run-parts [--report] DIR` runs DIR's executables and is silent when there are none.

- [ ] Steps: tests (the dump's first and last lines and its COPY counts of 20, 15 and 60 rows; gzip's output is the same every time; running backup.sh as root writes `/var/backups/shop-2026-11-01.sql.gz`, while as dev it fails with the captured script error) → FAIL → implement → PASS → commit `feat(shell): pg_dump, gzip and run-parts`.

### Task 7: cron and crontab

**Files:**
- Create `packages/shell/src/cron.ts` (the five-field parser and matcher, plus firing) and its test.
- Create `packages/shell/src/commands/crontab.ts` and its test.
- Modify `shell.ts` so `advance()` fires cron.
- Modify `machine.ts`: `/var/spool/cron/crontabs` (`drwx-wx--T root crontab`), and crontab 39664 (`-rwxr-sr-x root crontab`).

**Interfaces:**
- **Fields.** Lists, ranges, steps, `*`, names (jan, mon) and Sunday as 0 or 7. Day of month and day of week combine by OR when both are restricted.
- **Sources.** `/etc/crontab` and `/etc/cron.d/*` (with a user field) and `/var/spool/cron/crontabs/USER`, read fresh each minute. A `%` ends the command, and the rest is stdin.
- **A job's journal lines.** Each job logs `CRON[p]: pam_unix(cron:session): session opened for user U(uid=N) by root(uid=0)`, then `CRON[p+1]: (U) CMD (cmd)`, then optionally the No MTA line, then `session closed for user U`.
- **crontab.** `crontab -l`, `crontab -r`, `crontab FILE`, `crontab -` and `-u USER` (root only). `-e` gives a note that this shell has no editor.

- [ ] Steps: tests (`sleep 16h` fires the hourly line 16 times and the backup once, in order, ending at 02:00; with backup.sh 0644 there's a CMD line, a No MTA line and no backup; after `chmod +x`, the backup file exists at Nov  2 02:00; a dev crontab `*/15 * * * * date >> ~/ticks.log` gives four lines after `sleep 1h`; the captured crontab messages) → FAIL → implement → PASS → commit `feat(shell): cron and crontab`.

### Task 8: The processes check

**Files:**
- Modify `packages/schema/src/shell.ts` to add `"processes"` to `check`.
- Modify `packages/shell/src/check.ts`, `check.test.ts`, and `apps/web/ui/shell/ShellFeedbackCard.tsx` (no compare block for this kind).

**Interfaces:**
- `checkShellTask` with `check: "processes"` returns `{ ok: false, kind: "processes", message }`. The messages read like `python3 /opt/shop/export.py (PID 1488) is still running.`, `nginx: worker process isn't running yet.`, `shop-api.service is still active.` and `shop-api.service is enabled; it should be disabled.`.
- For a files task, a crontab under `/var/spool/cron/crontabs/` compares its entries with whitespace collapsed.

- [ ] Steps: tests (Review Focus 5; a restart counts as new; extra spaces in a crontab still pass) → FAIL → implement → PASS → commit `feat(shell): tasks that check processes and services`.

### Task 9: Lesson 12, processes

Walk (9 steps):
- `a-process` (concept);
- `your-shell`: `ps`;
- `everyone`: `ps aux`;
- `parents`: `ps -ef`;
- `whose-parent` (predict): `ps -o pid,ppid,cmd -p 1467`. Options: "systemd (PID 1)", "sshd: dev@pts/0 (PID 1466)", "cron (PID 548)". Answer 1.
- `find-by-name`: `pgrep -a node`;
- `grep-finds-itself` (watch-out): `ps aux | grep python3`;
- `top`: `top`;
- `sort` (pattern): `ps aux --sort=-%mem | head -n 4`.

Tasks (all output):
- `api-pid`: `pgrep -f server.js`; starter `pgrep server.js`;
- `dev-procs`: `ps -u dev`; starter `ps`;
- `top-memory`: `ps aux --sort=-%mem | head -n 4`; starter `ps aux | head -n 4`;
- `export-parent`: `ps -o ppid= -p 1488`; starter `ps -o ppid -p 1488`.

- [ ] Steps: the content check fails → write and register the lesson → mutation check → commit `feat(linux): lesson 12, processes`.

### Task 10: Lesson 13, signals

Walk (8 steps):
- `signals` (concept: TERM, KILL, and Ctrl+C sending INT);
- `list`: `kill -l`;
- `handler`: `cat /opt/shop/export.py`;
- `term`: `kill 1488`, then `ls -l /tmp`;
- `kill-9` (predict): `kill -9 1488`, then `ls /tmp`. Options: "Nothing", "export.lock", "export.lock and export.py". Answer 1.
- `not-yours` (watch-out): `kill 812`;
- `by-name`: `pkill -f export.py`, then `pgrep -a python3`;
- `sudo-kill` (pattern): `sudo kill -HUP 701`, then `pgrep -a nginx`.

Tasks:
- `pause-export`: processes, `kill -STOP 1488`; starter `pgrep -a python3`;
- `stop-worker`: processes, `sudo kill -9 703`; starter `kill -9 703` (the walk's pattern step already reloads nginx with HUP, so no task does);
- `term-number`: output, `kill -l TERM`; starter `kill -l`;
- `quit-nginx`: processes, `sudo kill 701`; starter `kill 701`.

- [ ] Steps as Task 9; commit `feat(linux): lesson 13, kill and signals`.

### Task 11: Lesson 14, systemd

Walk (9 steps):
- `services` (concept);
- `status`: `systemctl status shop-api`;
- `unit-file`: `systemctl cat shop-api`;
- `needs-root` (watch-out): `systemctl restart shop-api`;
- `restart`: `sudo systemctl restart shop-api`, then `systemctl status shop-api`;
- `crash` (predict): `sudo kill -9 812`, then `systemctl status shop-api`. Options: "inactive (dead)", "active (running) with a new Main PID", "failed". Answer 1.
- `journal` (pattern): `sudo kill -9 812`, then `journalctl -u shop-api -n 5`;
- `clean-exit`: `sudo kill 812`, then `systemctl is-active shop-api`;
- `boot`: `systemctl is-enabled shop-api`.

Tasks:
- `no-boot`: files on the `multi-user.target.wants` link, `sudo systemctl disable shop-api`; starter `systemctl is-enabled shop-api`;
- `api-log`: output, `journalctl -u shop-api -n 2`; starter `systemctl status shop-api`;
- `nginx-restart`: processes, `sudo systemctl restart nginx`; starter `systemctl restart nginx`;
- `cron-active`: output, `systemctl is-active cron`; starter `systemctl status cron`.

- [ ] Steps as Task 9; commit `feat(linux): lesson 14, systemd and services`.

### Task 12: Lesson 15, cron

Walk (9 steps):
- `five-fields` (concept);
- `system-job`: `cat /etc/cron.d/shop-backup`;
- `hourly` (predict): `cat /etc/crontab`. Options: "Every 17 minutes", "At 17 minutes past every hour", "At 17:00 every day". Answer 1.
- `clock`: `sleep 16h`, then `date`;
- `it-ran`: `sleep 16h`, then `journalctl -u cron -n 4`;
- `silent-failure` (watch-out): `sleep 16h`, then `ls /var/backups`;
- `fix`: `chmod +x ~/shop/scripts/backup.sh && sleep 16h && ls -l /var/backups`;
- `your-crontab`: `crontab -l`;
- `install` (pattern): `echo '*/15 * * * * date >> ~/ticks.log' | crontab -`, then `sleep 1h`, then `cat ~/ticks.log`.

Tasks:
- `half-past-two`: files on `/var/spool/cron/crontabs/dev`, `echo '30 2 * * * /home/dev/shop/scripts/backup.sh' | crontab -`; starter `crontab -l`;
- `weekdays`: files on the same crontab, `echo '0 9 * * 1-5 /home/dev/shop/scripts/backup.sh' | crontab -`; starter `echo '0 9 * * * /home/dev/shop/scripts/backup.sh' | crontab -`;
- `cron-journal`: output, `sleep 16h && journalctl -u cron -n 3`; starter `journalctl -u cron -n 3`;
- `backup-file`: output, `chmod +x ~/shop/scripts/backup.sh && sleep 16h && ls /var/backups`; starter `sleep 16h && ls /var/backups`.

- [ ] Steps as Task 9; commit `feat(linux): lesson 15, cron jobs`.

### Task 13: Smoke checks

- `linux_subject` → "15 open now" / "15 of 20 open".
- `linux_module4`:
  - lesson 12's `top` step shows export.py first;
  - lesson 13's `not-yours` step shows the refusal;
  - lesson 14's `crash` step, once answered, shows Main PID 2041;
  - lesson 15's `fix` step lists `shop-2026-11-02.sql.gz`;
  - on `/linux/signals`, `kill -STOP 1488` solves task 1.
- [ ] Run → commit `test(web): smoke-check Linux lessons 12–15`.

## Closing checks

- `timeout 590 pnpm vitest run`, `pnpm -w run lint`, `pnpm typecheck` and `(cd apps/web && npx next build)` all pass.
- Smoke: `linux_subject linux_walkthrough linux_tasks linux_module1 linux_module2 linux_module3 linux_module4 api_subject sql_subject` all print `ok`.
