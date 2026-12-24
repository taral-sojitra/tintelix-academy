# Linux PR 7: Remote and network (lessons 19–20) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lessons 19 (SSH) and 20 (curl, ping, ss) open on the Linux page, and the subject is complete at 20 of 20. Lesson 19 starts on a second machine, `laptop`, that logs in to `shop-server` with a key. Lesson 20 checks, from the server, whether it's reachable, listening and answering.

**Architecture:**
- A machine is still one `Shell`. The laptop keeps the machines it can reach in a small network map and creates the server on first use (a normal `createShell()`), so the server's files persist across connections.
- An interactive `ssh` session is delegation: while it's open, the laptop's `run`, `prompt`, `waiting` and `cancelInput` go to the server's shell, and `active()` names the machine the learner is on. Views, the walkthrough and the breakdown read `active()`.
- Keys are real OpenSSH formats built from deterministic bytes, so fingerprints, randomart, `ssh-keygen -y` and hashed known_hosts lines are computed exactly as OpenSSH computes them.
- `curl` talks to the APIs subject's shop (`createShop()` from `@tintelix/api`), one shop per server machine; nginx on port 80 proxies to it on 127.0.0.1:3000. `ss` builds its sockets from the process table, so a stopped API disappears from it.

**Tech Stack:** TypeScript (packages/shell, packages/schema, packages/api, content), React (apps/web/ui/shell), Vitest, Python Playwright smoke tests.

**Spec:** docs/superpowers/specs/2026-12-24-linux-design.md ("the SSH lesson starts on a second machine, `laptop`"; "`ssh` to a second machine, `curl` against the APIs subject's shop, fixed numbers for `ping` and `ss`"). Lessons 19–20 are in content/linux/subject.ts, module "Remote and network".

## Global Constraints

- Output matches what was captured in this session on Ubuntu 24.04: OpenSSH_9.6p1 Ubuntu-3ubuntu13.20 (ssh, ssh-keygen, scp, ssh-copy-id), iputils-ping 20240117, iproute2 6.1.0 (ss), curl 8.5.0. Forms not captured are ledger rulings.
- Addresses: the server is `shop-server`, private 10.0.1.25 (as SSH_CONNECTION already says), public **198.51.100.24**. The laptop is `laptop`, LAN 192.168.1.23, seen by the server as 203.0.113.50. The laptop's /etc/hosts maps `shop-server` to 198.51.100.24; `api.tintelix.app` resolves to 198.51.100.24 everywhere.
- Program sizes in /usr/bin (both machines): ssh 846888, scp 137816, ssh-keygen 453056, ssh-copy-id 13078, ping 89800, ss 132168, curl 297288.
- The 10,000-command budget per line, `wholeLine` for questions, and notes instead of fake errors all still apply. A program that asks (ssh's yes/no, ssh-keygen's prompts) asks only when it is the whole line.
- Starters and solutions stay one command line. Lesson ids: `linux-ssh`, `linux-network-tools`; titles, topics and buildsOn from subject.ts.
- Unsigned commits: `git -c commit.gpgsign=false commit`. Don't run prettier. Tidy `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` and `apps/web/e2e/__pycache__` after any dev server or build.

## Review Focus

1. **A learner can always get back to the laptop.** `exit`, `logout` and Ctrl+D at the server's prompt close the session with `logout` and `Connection to <host> closed.`; Ctrl+C at a yes/no or passphrase prompt cancels it; Reset starts both machines over. `exit` inside `sudo -i` on the server leaves only the root shell. (Tasks 1, 4)
2. **Which machine runs what.** In `ssh host 'cmd' | wc -l` the command runs on the server and `wc` on the laptop; a redirect after the quoted command writes on the laptop; `~` inside quotes is the server's home and outside is the laptop's. (Task 4)
3. **Key checks follow OpenSSH.** A private key readable by group or others is ignored with the UNPROTECTED warning; `-i` replaces the default keys and a missing `-i` file only warns; root and unknown users get `Permission denied (publickey)`; there is no password login. (Task 4)
4. **Deterministic keys can't make checks unfair.** The same `ssh-keygen` command on the learner's machine and the solution's machine makes the same key, whatever was run before. (Task 2)
5. **The network tools agree with the machine.** Stopping shop-api makes `curl localhost:3000` fail with (7), nginx answer 502, and `ss -tln` lose 127.0.0.1:3000; starting it brings all three back. `curl … | jq` shows curl's progress meter on stderr unless `-s`. (Tasks 7, 8)

---

### Task 1: Two machines and the network

**Files:**
- Modify: `packages/shell/src/machine.ts` (laptop seed; server gains ~/.ssh and sshd/nginx config), `packages/shell/src/procs.ts` (laptop processes), `packages/shell/src/systemd.ts` (units only for processes that exist), `packages/shell/src/shell.ts`, `packages/schema/src/shell.ts`, `packages/shell/src/commands/basic.ts` (`hostname -I`)
- Test: `packages/shell/src/network.test.ts` (new), `packages/schema/src/shell.test.ts`

**Interfaces:**
- Produces:
  - `createShell(options: { user?: string; cwd?: string; machine?: "server" | "laptop" })`.
  - `ShellLesson.start.machine?: "laptop"`.
  - `Shell.machine: "server" | "laptop"`.
  - `Shell.reach(name: string): { shell: Shell; address: string } | null` resolves `shop-server` (laptop only, through /etc/hosts), `198.51.100.24`, `api.tintelix.app`, and the machine's own names. It creates the server once and keeps it.
  - `Shell.active(): Shell`.
  - `Shell.remote: { shell: Shell; host: string } | null`.
  - `Shell.login(): void` re-seeds a fresh login on a machine whose files persist: env, cwd home, options, functions, aliases, sudo sessions and pending input. It then sources ~/.profile.
  - `Shell.syncClock(other: Shell): void` advances the machine that is behind to the other's `now`.
  - `Shell.sshSession: boolean` (set on the server while the laptop is connected).

The laptop:
- `/etc/hostname` is `laptop`, and `/etc/hosts` is `127.0.0.1 localhost\n127.0.1.1 laptop\n198.51.100.24 shop-server\n`.
- passwd and group: `dev` (uid 1000), groups dev and sudo.
- `/home/dev/.ssh` (700):
  - `id_ed25519` (600) and `id_ed25519.pub` (644), comment `dev@laptop`.
  - `known_hosts` (644): two hashed lines, for `198.51.100.24` and `shop-server`.
- `~/projects/shop-api/package.json` (version 1.4.3), an empty `~/Downloads`, and the same `.profile`/`.bashrc`.
- Processes: init (1), kthreadd (2), journald (312), `/usr/libexec/gnome-terminal-server` (1980), and the learner's bash (2214 on pts/0).

The server gains:
- `/home/dev/.ssh` (700) with `authorized_keys` (600) holding dev@laptop's public key.
- `/etc/ssh/sshd_config.d/60-cloudimg-settings.conf` containing `PasswordAuthentication no`.
- `/etc/nginx/sites-enabled/shop-api` (listen 80; `proxy_pass http://127.0.0.1:3000;`).
- The seven programs.

`hostname -I` prints `10.0.1.25 ` on the server and `192.168.1.23 ` on the laptop (each with a trailing space).

- [ ] **Step 1: Write the failing tests**
  - `network.test.ts` › "starts a laptop that knows the server by name":
    - `createShell({ machine: "laptop" })` has prompt `dev@laptop:~$ `.
    - `ls -l ~/.ssh` shows three entries with modes 600/644/644.
    - `cat /etc/hosts` matches the laptop's file.
    - `reach("shop-server")!.address` is `198.51.100.24`, and calling it twice returns the same shell.
    - On the server, `reach("shop-server")` is the server itself.
  - "the server's ~/.ssh holds the laptop's key": `cat ~/.ssh/authorized_keys` on a server equals the laptop's `cat ~/.ssh/id_ed25519.pub`.
  - "hostname -I names each machine's address".
  - "login() gives a fresh session on the same files": `x=1; cd /tmp; touch /tmp/kept` then `login()`, after which `echo "[$x]"; pwd; ls /tmp/kept` prints `[]`, `/home/dev` and `/tmp/kept`.
  - schema: `start: { machine: "laptop" }` parses, and `machine: "mars"` fails.
- [ ] **Step 2: Run** `pnpm vitest run packages/shell/src/network.test.ts packages/schema/src/shell.test.ts`. Expected: FAIL (`machine` unknown, no `reach`).
- [ ] **Step 3: Implement**
  - Split `seedMachine` into a shared base (the root tree, /usr/bin programs, /etc basics) plus `seedServer` and `seedLaptop`.
  - The key files come from Task 2's `keyFiles(host, path, comment)`. In Task 1, create them through the same function once it lands. Until then, use a placeholder recorded in the ledger.
  - `seedProcs(now, machine)`.
  - `Systemd` creates a unit only when its process exists, or when it is a unit with no processes.
  - Then run the whole suite. Older tests that list the server's home with `-a` gain `.ssh`; update them and ledger it.
- [ ] **Step 4: Run** the Step 2 command, then `pnpm vitest run packages/shell content/linux`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(shell): a laptop and a network to reach the server from`.

### Task 2: Keys, fingerprints and known_hosts

**Files:**
- Create: `packages/shell/src/ssh/keys.ts`, `packages/shell/src/ssh/keys.test.ts`
- Modify: `packages/api/src/index.ts` (export `sha256`, `b64`, `fromB64`, `utf8` from crypto), `packages/shell/package.json` (depend on `@tintelix/api`)

**Interfaces:**
- Produces:
  - `makeKey(host: string, path: string, comment: string): Key`, where `Key = { pub: Uint8Array /*32*/; secret: Uint8Array /*64*/; comment: string }` and the bytes are SHA-256 of `ssh-keygen\0${host}\0${path}\0${comment}` (secret = SHA-256 of that digest, then pub).
  - `privateFile(key): string` is the real unencrypted `openssh-key-v1` format, base64 at 70 columns. Its checkint comes from the key bytes, not random.
  - `readPrivate(text): Key | null`.
  - `publicLine(key): string` is `ssh-ed25519 <base64 blob> <comment>\n`.
  - `readPublic(line): { blob: Uint8Array; comment: string } | null`.
  - `fingerprint(blob): string` is `SHA256:<base64 no padding>`.
  - `randomart(fingerprintDigest: Uint8Array): string[]` is the 11 lines of OpenSSH's drunken bishop, with header `+--[ED25519 256]--+` and footer `+----[SHA256]-----+`.
  - `hashHost(name: string, salt: Uint8Array): string` is `|1|<b64 salt>|<b64 HMAC-SHA1(salt, name)>`.
  - `hostMatches(entry: string, name: string): boolean`.
  - `HOST_KEY: Key`, the server's ED25519 host key from `makeKey("shop-server", "/etc/ssh/ssh_host_ed25519_key", "root@shop-server")`.
  - `keyFiles(host, path, comment): { priv: string; pub: string }`.
- Write SHA-1 and HMAC-SHA1 here. SHA-256 comes from `@tintelix/api`.

- [ ] **Step 1: Write the failing tests**, from this session's captures:
  1. "reads a real private key": `readPrivate(CAPTURED_DEPLOY_PRIVATE)` gives the pub whose `publicLine` is `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIPze7JQXpAEcPlococsE4ItR3P0jrxRf0YScnr0eR7Cl deploy@laptop\n`. Re-encoding with `privateFile` gives back the same 399-byte text, given its checkint.
  2. "fingerprints a key": the captured pub gives `SHA256:u7AIlD3AliWbEmLd9tUl3XtKWji2yCFZTLtCa6BEvn8`.
  3. "draws OpenSSH's randomart": that fingerprint's digest draws the captured 11 lines exactly, starting `|o.o +    oo.o..  |`.
  4. "hashes a known_hosts name": using the salt from the captured line `|1|oOpPfhmLyxv+1xe3mJwJpk8mgV4=|…`, `hashHost("[127.0.0.1]:2222", salt)` gives the captured line's first field.
  5. "makes the same key for the same command anywhere": `makeKey("laptop","/home/dev/.ssh/ci","dev@laptop")` is equal in two calls, and differs when the path or comment differs.
  6. "file sizes match OpenSSH": the private file's length comes from the format (the private section pads to a multiple of 8). The captured sizes are 399 bytes for comment `deploy@laptop`, 399 for `dev@vm` and 387 for `ci`.
- [ ] **Step 2: Run** `pnpm vitest run packages/shell/src/ssh/keys.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement `keys.ts`** as specified. Drunken bishop: a 17×9 field and the start at the centre. Each byte gives four moves, low bits first. Characters ` .o+=*BOX@%&#/^` with `S` at the start and `E` at the end.
- [ ] **Step 4: Run** Step 2's command. Expected: PASS. Then replace Task 1's placeholder keys with `keyFiles` and rerun `pnpm vitest run packages/shell`.
- [ ] **Step 5: Commit** `feat(shell): OpenSSH key formats, fingerprints and hashed known_hosts`.

### Task 3: ssh-keygen

**Files:**
- Create: `packages/shell/src/commands/ssh.ts` (ssh-keygen here; ssh, scp and ssh-copy-id are added in Tasks 4–5), `packages/shell/src/commands/ssh.test.ts`
- Modify: `packages/shell/src/commands/index.ts`, `packages/shell/src/shell.ts` (`ask(prompt, answer, { secret })`: a secret answer is returned with `line: ""`)

**Interfaces:**
- Consumes: Task 2's `makeKey`, `privateFile`, `publicLine`, `fingerprint`, `randomart`, `readPrivate`, `readPublic`.
- Produces:
  - `ssh-keygen`, supporting:
    - `-t ed25519`
    - `-f file`
    - `-N pass` (only `''`)
    - `-C comment` (default `user@host`)
    - `-q`
    - `-l -f`
    - `-y -f`
    - `-R host`, which removes matching known_hosts lines and prints `# Host shop-server found: line 2`, `/home/dev/.ssh/known_hosts updated.` and `Original contents retained as /home/dev/.ssh/known_hosts.old`.
  - `Shell.ask` accepts `{ secret?: boolean }`.

Output is exactly as captured:
- When ~/.ssh is missing: `Created directory '/home/dev/.ssh'.` (made 700).
- `Generating public/private ed25519 key pair.`
- The two "saved in" lines, the fingerprint line and the randomart.
- An existing file: `… already exists.` then `Overwrite (y/n)? `. This asks only at a whole line; elsewhere, with no answer, it exits 1 as captured.
- With no `-f` it asks `Enter file in which to save the key (/home/dev/.ssh/id_ed25519): `, then for a passphrase twice (secret).
- A non-empty passphrase stops with a note ("This practice ssh-keygen keeps no passphrases: press Enter for none, or use -N ''. On your own laptop a passphrase protects the key if the laptop is stolen") and exit 1, writing nothing.
- `-t rsa` (or any other type): no stderr, a note (only ed25519 here), exit 1. `-t foo`: `unknown key type foo`, exit 255.
- A missing file: `ssh-keygen: /home/dev/.ssh/nope: No such file or directory`, exit 255.
- New files: private 600, public 644, owned by the user.

- [ ] **Step 1: Write the failing tests**:
  - "makes a key pair as OpenSSH prints it": `ssh-keygen -t ed25519 -f ~/.ssh/ci -N '' -C ci@laptop` prints these lines in order, then the 11 randomart lines:
    - `Generating public/private ed25519 key pair.`
    - `Your identification has been saved in /home/dev/.ssh/ci`
    - `Your public key has been saved in /home/dev/.ssh/ci.pub`
    - `The key fingerprint is:`
    - `<fp> ci@laptop`
    - `The key's randomart image is:`
  - Then `ls -l ~/.ssh/ci ~/.ssh/ci.pub` shows `-rw-------` and `-rw-r--r--`, with the sizes the format gives (82 + comment length for the public file).
  - "-l and -y read keys back": `ssh-keygen -lf ~/.ssh/id_ed25519.pub` prints `256 <fp> dev@laptop (ED25519)`, and `ssh-keygen -y -f ~/.ssh/id_ed25519` equals `cat ~/.ssh/id_ed25519.pub`.
  - "asks, and keeps passphrases out of the transcript":
    - `ssh-keygen` waits with the file prompt. Enter accepts the default, which already exists, so the next prompt is `Overwrite (y/n)? `; `n` exits 1.
    - In a laptop whose key was removed, Enter, Enter, Enter makes the key.
    - A typed passphrase is returned with `line: ""` and gets the note.
  - "the -t, missing-file and -R cases" as captured above.
- [ ] **Step 2: Run** `pnpm vitest run packages/shell/src/commands/ssh.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** The prompts chain through `ask`, and each asks only when `wholeLine` (otherwise read stdin, as apt does).
- [ ] **Step 4: Run** Step 2's command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(shell): ssh-keygen`.

### Task 4: ssh, the client and the server's sshd

**Files:**
- Modify: `packages/shell/src/commands/ssh.ts`, `packages/shell/src/shell.ts` (delegation in `run`/`prompt`/`waiting`/`cancelInput`; `exit`/`logout` close an ssh session), `packages/shell/src/commands/basic.ts` (`logout`)
- Create: `packages/shell/src/ssh/client.ts` (config, identities, auth, known_hosts check)
- Test: `packages/shell/src/commands/ssh.test.ts`

**Interfaces:**
- Consumes: Task 1's `reach`, `login`, `syncClock`, `remote` and `active`; Task 2's helpers.
- Produces:
  - `ssh [-i file] [-p port] [-l user] [-o Key=Value]… [-q] destination [command…]`, plus `-t`/`-T`, which get a note.
  - `readConfig(text, host): { hostName, user, port, identityFiles, identitiesOnly, strict }`. Host patterns use `*` and `?`, and the first value wins, as ssh does.
  - `connect(sh, ctx, target): { ok: true; server: Shell; host: string } | { ok: false; status: 255 }` prints every captured failure to stderr.

The rules, all as captured:
- **Resolving the destination:**
  - An unknown name gives `ssh: Could not resolve hostname <name>: Name or service not known`, exit 255.
  - Any port but 22 gives `ssh: connect to host <addr> port <p>: Connection refused`.
  - An address no machine has (e.g. 10.0.1.99) gives `ssh: connect to host 10.0.1.99 port 22: Connection timed out`. This is from knowledge, after 0 s on the clock, and is ledgered.
- **Known hosts:**
  - Look up the HostName and port (`[host]:port` when not 22) against hashed lines.
  - When the host is unknown and the line is whole, ask. The prompt text: `The authenticity of host '<name> (<addr>)' can't be established.`, `ED25519 key fingerprint is <fp>.`, then either `This key is not known by any other names.` or `This host key is known by the following other names/addresses:` with `    ~/.ssh/known_hosts:<n>: [hashed name]`, then `Are you sure you want to continue connecting (yes/no/[fingerprint])? `.
  - `yes` or the fingerprint → `Warning: Permanently added '<name>' (ED25519) to the list of known hosts.` on stderr, and append a hashed line.
  - `no` → `Host key verification failed.`, exit 255.
  - Anything else → `Please type 'yes', 'no' or the fingerprint: `.
  - Without a whole line, or with no tty: `Host key verification failed.`, exit 255, plus a note.
  - `-o StrictHostKeyChecking=accept-new` adds without asking, and `=no` connects too.
- **Identities:** `-i` and IdentityFile files replace the defaults (`id_ed25519`, then `id_ecdsa`, `id_rsa`, where present). A missing `-i` file prints `Warning: Identity file <p> not accessible: No such file or directory.` and is dropped. A private key with any group or other bit set prints the five-line UNPROTECTED block plus `Load key "<p>": bad permissions`, and is skipped.
- **The server's sshd:**
  - It accepts a key whose public blob is a line of the user's `~/.ssh/authorized_keys` (readable by that user on the server).
  - Otherwise: `<user>@<name>: Permission denied (publickey).`, exit 255.
  - Root has no authorized_keys.
- **Session:**
  - On login, `server.login()` and `syncClock`.
  - Print the MOTD:
    - `Welcome to Ubuntu 24.04.1 LTS (GNU/Linux 6.8.0-1018-aws x86_64)`, a blank line, and the three ` * Documentation/Management/Support` lines.
    - A blank line, then ` System information as of Sun Nov  1 10:00:00 UTC 2026` (the clock), a blank line, and five landscape lines from knowledge.
    - A blank line, then `Last login: Sat Oct 31 18:02:44 2026 from 203.0.113.50`.
  - Then the laptop's `remote` is set; the prompt and every line go to the server.
  - `exit [n]` or `logout` at the server's top level prints `logout` there, then `Connection to <HostName> closed.` on stderr, and the laptop's `$?` is n.
- **Remote command:** the words are joined with spaces and run as `bash -c` on a fresh login. stdout and stderr go to the laptop's, and the exit status is the command's.

- [ ] **Step 1: Write the failing tests** (laptop machine unless said):
  1. "logs in with the key and comes back":
     - `ssh shop-server`: stdout starts with the Welcome line and `remote` is set.
     - `prompt()` is `dev@shop-server:~$ `.
     - `hostname` prints `shop-server`.
     - `active().machine` is `server`.
     - `exit` → stdout `logout\n`, stderr `Connection to 198.51.100.24 closed.\n`; the prompt is `dev@laptop:~$ `.
  2. "runs one command there and pipes it here":
     - `ssh shop-server hostname` prints `shop-server\n`.
     - `ssh shop-server 'wc -l < ~/shop/data/orders.csv'` equals the server's own count.
     - `ssh shop-server 'cat ~/shop/data/orders.csv' | wc -l` equals it too (Review Focus 2).
     - `ssh shop-server 'echo out; echo err >&2; exit 3'` gives `["out\n", "err\n", 3]`.
     - `ssh shop-server nosuchcmd` gives `bash: line 1: nosuchcmd: command not found` and 127.
  3. "files stay on the server between connections": `ssh shop-server 'touch ~/from-laptop'` then `ssh shop-server 'ls ~/from-laptop'` prints it; `ls ~/from-laptop` on the laptop fails.
  4. "refuses without the right key" (Review Focus 3):
     - root gives `root@198.51.100.24: Permission denied (publickey).` with 255.
     - `chmod 644 ~/.ssh/id_ed25519` gives the UNPROTECTED block and denied.
     - `-i ~/.ssh/nope` warns and still logs in.
     - `ssh-keygen -q -t ed25519 -f ~/.ssh/ci -N '' && ssh -i ~/.ssh/ci shop-server true` is denied.
  5. "asks about a host it hasn't met":
     - `ssh dev@api.tintelix.app hostname` waits with the prompt, showing `known by the following other names`.
     - `yes` prints the warning and `shop-server`.
     - `no` → `Host key verification failed.` with 255.
     - mid-line (`ssh dev@api.tintelix.app hostname; echo after`) fails at once and prints `after`.
     - `-o StrictHostKeyChecking=accept-new` adds without asking.
  6. "reads ~/.ssh/config": after `printf 'Host prod\n  HostName 198.51.100.24\n  User dev\n' > ~/.ssh/config`, `ssh prod whoami` prints `dev`, and after exiting a `ssh prod` session the message names `198.51.100.24`.
  7. "names its failures": `ssh nosuch` (resolve), `ssh -p 2222 shop-server` (refused) and `ssh` (the captured usage), each with 255.
  8. "gets out cleanly" (Review Focus 1):
     - `sudo -i` on the server, then `exit` → back to dev on the server.
     - `exit` again → the laptop.
     - Ctrl+C (`cancelInput`) at the yes/no prompt → `^C` and status 130.
     - `logout` closes the session like `exit`.
- [ ] **Step 2: Run** `pnpm vitest run packages/shell/src/commands/ssh.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `client.ts` and the `ssh` command, then the delegation in `Shell`:
  - `run` while `remote` → sync the clocks and call `remote.shell.run(line)`.
  - If that line closed the session, add the closing line and clear `remote`.
  - Return the result, with `prompt` taken from the laptop's view before the line.
- [ ] **Step 4: Run** Step 2's command, then `pnpm vitest run packages/shell`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(shell): ssh logs in to the server with a key`.

### Task 5: scp and ssh-copy-id

**Files:**
- Modify: `packages/shell/src/commands/ssh.ts`
- Test: `packages/shell/src/commands/ssh.test.ts`

**Interfaces:**
- Consumes: Task 4's `connect`.
- Produces:
  - `scp [-r] [-P port] [-i file] [-q] source… target`. Either side may be `[user@]host:path`, and the remote `~` and relative paths are the remote home.
  - `ssh-copy-id [-i file] [-p port] [-f] [-n] [user@]host`.

The rules, as captured:
- **scp progress line:** when stdout is a terminal, each file prints one line (no `\r`). The format: the name padded to 44, then ` 100% `, then `format_size` (`%4d ` with no unit under 10000, else `%4dKB`/`MB`), a space, then `format_rate` (`%3d.%dKB`…), then `/s   00:00    `. The rate is a fixed 640 KiB/s per file and is ledgered as made up.
- **scp errors:**
  - `scp: /nope: No such file or directory`, status 1.
  - `scp: dest open "/root/report.csv": Permission denied` and `scp: failed to upload file report.csv to /root/`, status 1.
  - `scp: local "dir" is not a regular file` and `scp: failed to upload file dir to /tmp/`, status 1 (without -r).
  - `scp: stat local "nope.csv": No such file or directory`, status 255.
  - The captured usage, status 1.
- Copies keep the source's mode, take the current time and belong to the user who wrote them.
- **ssh-copy-id:** prints the INFO lines to stderr, then `\nNumber of key(s) added: 1\n\nNow try logging into the machine, with:   "ssh '<user>@<host>'"\nand check to make sure that only the key(s) you wanted were added.\n\n` to stdout. On the server, ~/.ssh (700) and authorized_keys (600) are created if missing.
  - An already present key gives the WARNING lines (`All keys were skipped…` and the `-f` hint), status 0.
  - `-i x` without `.pub` uses `x.pub`.
  - A missing file gives `\n/usr/bin/ssh-copy-id: ERROR: failed to open ID file '<p>': No such file`, status 1.
  - No host gives the captured usage, status 1.
  - With no key that can log in: `/usr/bin/ssh-copy-id: ERROR: … Permission denied (publickey).` and a note (password login is off on this server), status 1.

- [ ] **Step 1: Write the failing tests**:
  - "copies a file down and up":
    - `scp shop-server:~/shop/data/products.csv ~/Downloads/` prints one progress line starting `products.csv` and ending `/s   00:00    `.
    - `cat ~/Downloads/products.csv` equals the server's file.
    - `scp ~/projects/shop-api/package.json shop-server:/tmp/` puts it on the server, owned by dev.
    - Piped (`scp … | cat`), there's no progress line.
  - "names scp's failures" (the five above).
  - "copies a directory with -r".
  - "installs a public key once":
    - `ssh-keygen -q -t ed25519 -f ~/.ssh/ci -N '' && ssh-copy-id -i ~/.ssh/ci.pub shop-server` gives stdout with `Number of key(s) added: 1` and the `ssh 'dev@shop-server'` line.
    - `ssh -i ~/.ssh/ci -o IdentitiesOnly=yes shop-server whoami` prints `dev`.
    - Running ssh-copy-id again gives the WARNING.
    - The server's authorized_keys has two lines.
  - "ssh-copy-id's errors".
- [ ] **Step 2: Run** `pnpm vitest run packages/shell/src/commands/ssh.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** Step 2's command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(shell): scp and ssh-copy-id`.

### Task 6: The lesson UI, walkthrough and checker follow the active machine

**Files:**
- Modify: `packages/shell/src/walk.ts`, `packages/shell/src/shell.ts` (`explainLine` explains on `active()`), `packages/shell/src/check.ts` (files paths may be `host:path`), `apps/web/ui/shell/ShellLessonView.tsx`, `apps/web/ui/shell/ShellWalkthrough.tsx`, the file view's caller
- Test: `packages/shell/src/walk.test.ts`, `packages/shell/src/check.test.ts`, `apps/web/ui/shell/ShellLessonView.test.tsx`

**Interfaces:**
- Consumes: `active()`, `reach()`.
- Produces:
  - `runShellStep` returns `shell: shell.active()` and that machine's changes.
  - A files task path `shop-server:~/.ssh/authorized_keys` is compared on the machine `reach("shop-server")` gives, in both the learner's and the solution's network, with `~` as that machine's user home.
  - The task view's Files panel and the breakdown use `session.shell.active()`.

- [ ] **Step 1: Write the failing tests**:
  - walk: a step `ssh shop-server\nhostname` on a laptop start returns a run whose shell is the server.
  - check: a files task on `shop-server:~/.ssh/authorized_keys` with solution `ssh-keygen -q -t ed25519 -f ~/.ssh/ci -N '' && ssh-copy-id -i ~/.ssh/ci.pub shop-server`:
    - fails before (with a message naming `shop-server:~/.ssh/authorized_keys`);
    - passes after the learner runs the two commands separately;
    - passes again after they ran an extra `ssh-keygen` of another key first (Review Focus 4).
  - view: after `ssh shop-server` the Files panel lists `shop`, and after `exit` it lists `projects`.
- [ ] **Step 2: Run** `pnpm vitest run packages/shell/src/walk.test.ts packages/shell/src/check.test.ts apps/web/ui/shell`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** Step 2's command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): the Linux lesson views follow an ssh session`.

### Task 7: ping, ss and the netstat note

**Files:**
- Create: `packages/shell/src/commands/net.ts`, `packages/shell/src/commands/net.test.ts`, `packages/shell/src/net.ts` (addresses, name resolution, sockets from processes)
- Modify: `packages/shell/src/commands/index.ts`, `packages/shell/src/shell.ts` (the netstat note in the command-not-found chain)

**Interfaces:**
- Produces:
  - `resolve(sh, name): string | null`: localhost and 127.0.0.1, the machine's own names, `shop-server`, `api.tintelix.app`, `1.1.1.1`, `10.0.1.1` (the gateway) and any dotted quad.
  - `sockets(sh): Socket[]`, where `Socket = { state: "LISTEN" | "ESTAB"; local: string; port: number; peer: string; peerPort: number | "*"; recvQ; sendQ; users: { name: string; pid: number; fd: number }[] }`. It is derived from live processes:
    - sshd 601 on 0.0.0.0:22 and [::]:22, backlog 128.
    - nginx 701 (with workers 702 and 703, all fd 6) on 0.0.0.0:80 and [::]:80, backlog 511.
    - node (shop-api's main pid) on 127.0.0.1:3000, backlog 511.
    - postgres 640 on 127.0.0.1:5432 and [::1]:5432, backlog 200.
    - The ESTAB ssh session 10.0.1.25:22 ↔ 203.0.113.50:51822, users sshd 1466 and 1402, fd 4.

**ping** (iputils 20240117, as captured):
- The header is `PING <name> (<addr>) 56(84) bytes of data.`, and each reply is `64 bytes from <name> (<addr>): icmp_seq=N ttl=T time=X ms`. When the name is the address itself, the reply shows only the address.
- Then a blank line, `--- <name> ping statistics ---`, `N packets transmitted, N received, 0% packet loss, time Mms`, and the `rtt min/avg/max/mdev` line.
- The times are a fixed function of the address and the sequence number:
  - loopback about 0.03 ms (ttl 64)
  - 10.0.1.1 about 0.3 ms (ttl 64)
  - 1.1.1.1 about 1.2 ms (ttl 58)
  - 198.51.100.24 about 0.4 ms (ttl 64)
- The total time is `(N-1)*1000 + 30` ms.
- Without `-c`: 10 replies, then `^C` when on a terminal, the statistics and a note that Ctrl+C would stop it. The clock moves one second per reply.
- `-q` prints only the statistics.
- An unknown name: `ping: <name>: Name or service not known`, exit 2.
- An address on 10.0.1.0/24 that nobody has: `From 10.0.1.25 icmp_seq=N Destination Host Unreachable` lines, then `N packets transmitted, 0 received, +N errors, 100% packet loss, time Mms`, a blank line, exit 1.
- No argument: `ping: usage error: Destination address required`, exit 1.
- On the laptop, the server's addresses answer in about 18 ms (ttl 52).

**ss** (iproute2 6.1):
- Supports `-t -u -l -a -n -p -s`.
- Without `-n`, ports 22/80/5432 show as ssh/http/postgresql; 3000 stays a number.
- Columns: State, Recv-Q, Send-Q, `Local Address:` (right-aligned) with Port, `Peer Address:` (right-aligned) with Port, and Process. The header and every row are measured together.
- On a terminal, the line is padded to 80 by iproute2's `render_calc_width` (spread from the last column back; a column that would pass 80 starts a new screen line). Off a terminal there's no padding.
- `-p`: `users:(("nginx",pid=703,fd=6),("nginx",pid=702,fd=6),("nginx",pid=701,fd=6))`, but only processes the user may see (root sees all, dev sees none of these).
- `-u`: no UDP sockets (the header only).
- `ss` alone lists the ESTAB TCP rows, with a note that a real server also lists dozens of unix sockets.

netstat isn't installed. It gets the shell's command-not-found message, then the note: "netstat comes from net-tools, which Ubuntu no longer installs; ss shows the same: ss -tlnp is the old netstat -tlnp."

- [ ] **Step 1: Write the failing tests**:
  - "pings with fixed numbers": `ping -c 3 localhost` gives the exact lines and is the same twice.
  - The unreachable case, the unknown name, no argument and `-q`.
  - Without `-c`: 10 replies and the note.
  - "lists listening ports as ss lays them out":
    - `ss -tln` piped through `cat` gives the 65-column layout, rows in the order 22, 80, 3000, 5432 then IPv6.
    - At the terminal, every line is 80 wide.
    - The header at the terminal is `State   Recv-Q   Send-Q  …` with the same spreading rule checked against the captured 65 → 80 example.
  - "shows processes to root only": `ss -tlnp` as dev has no users; `sudo ss -tlnp` includes `users:(("node",pid=812,fd=19))` and makes 160-character terminal lines.
  - "follows the API": after `sudo systemctl stop shop-api`, `ss -tln` has no `127.0.0.1:3000`; after `start`, it's back, with the new pid under `-p`.
  - "netstat points to ss".
- [ ] **Step 2: Run** `pnpm vitest run packages/shell/src/commands/net.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** Step 2's command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(shell): ping and ss`.

### Task 8: curl against the shop

**Files:**
- Create: `packages/shell/src/commands/curl.ts`, `packages/shell/src/commands/curl.test.ts`
- Modify: `packages/shell/src/commands/index.ts`, `packages/shell/src/shell.ts` (one `createShop()` per machine, created on first request)

**Interfaces:**
- Consumes: `@tintelix/api`'s `createShop`, `requestFromParts` and `STATUS_TEXT`; Task 7's `resolve` and `sockets`.
- Produces:
  - `curl [-i] [-I] [-s] [-S] [-f] [-v] [-L] [-o file] [-O] [-w fmt] [-X method] [-H 'K: v']… [-d data] [--json data] url`.
  - `-w` understands `%{http_code}`, `%{size_download}`, `%{time_total}` (always 0.002) and `\n`.

Where a request goes:
- `http://localhost:3000` / `127.0.0.1:3000` → the shop, when shop-api's node process runs; otherwise `curl: (7) Failed to connect to localhost port 3000 after 0 ms: Couldn't connect to server`.
- `http://localhost`, `http://10.0.1.25` or `https://api.tintelix.app` → nginx. When nginx runs, it proxies to the shop, or answers 502 with nginx's page (`<html>…<center>nginx/1.24.0 (Ubuntu)</center>…`).
- Any other port → (7). An unknown host → `curl: (6) Could not resolve host: <name>`.

Reply headers:
- Direct: the shop's headers, then `Content-Length` (when missing), `Date: Sun, 01 Nov 2026 10:00:00 GMT` (the clock), `Connection: keep-alive` and `Keep-Alive: timeout=5`.
- Through nginx: `Server: nginx/1.24.0 (Ubuntu)`, `Date`, `Content-Type`, `Content-Length` and `Connection: keep-alive`, then the shop's other headers.
- The status line is `HTTP/1.1 <code> <text>`, and lines end in `\n`. Real curl prints `\r\n`; this is a ruling.

Requests:
- Defaults: `User-Agent: curl/8.5.0` and `Accept: */*`.
- `-d` posts with `Content-Type: application/x-www-form-urlencoded`.
- `--json` sets `Content-Type: application/json` and `Accept: application/json`.

Output rules:
- When stdout isn't a terminal and there's no `-s`, the progress meter goes to stderr: the two header lines and one final line, with made-up fixed speeds.
- `-o`/`-O` show the meter even on a terminal.
- With `-f`, a status of 400 or more → `curl: (22) The requested URL returned error: <code>`, exit 22.
- `-s` hides errors unless `-S`.
- No URL → `curl: try 'curl --help' or 'curl --manual' for more information`, exit 2.
- An unknown option → `curl: option --bogus: is unknown` plus the try line, exit 2.
- `-v` prints, as captured (without the proxy line):
  - `* Host localhost:3000 was resolved.`, `* IPv6: (none)`, `* IPv4: 127.0.0.1`
  - `*   Trying 127.0.0.1:3000...`, `* Connected to localhost (127.0.0.1) port 3000`
  - `> ` request lines, `> ` alone
  - `< ` reply lines, `< ` alone
  - `* Connection #0 to host localhost left intact`

- [ ] **Step 1: Write the failing tests**:
  - "gets JSON from the shop": `curl http://localhost:3000/v1/products/3` prints the shop's body for GET /v1/products/3 (taken from `createShop().handle`), plus a final `\n` only if the body has one.
  - "shows headers with -i and nginx's in front": `curl -i http://localhost/v1/products/3` starts with `HTTP/1.1 200 OK\nServer: nginx/1.24.0 (Ubuntu)\nDate: Sun, 01 Nov 2026 10:00:00 GMT\n`, then a blank line and the body.
  - "fails as curl does when the API stops" (Review Focus 5):
    - after `sudo systemctl stop shop-api`, `curl http://localhost:3000/v1/products` gives `["", "curl: (7) Failed to connect to localhost port 3000 after 0 ms: Couldn't connect to server\n", 7]`;
    - `curl -s -o /dev/null -w '%{http_code}\n' http://localhost/v1/products` prints `502`.
  - "status codes, -f and -w": 404 for /v1/products/999, and `-f` gives 22.
  - "posts": `curl -s --json '{"name":"Ada","email":"ada@example.com"}' http://localhost:3000/v1/customers` returns the shop's 201 body; a second GET sees the customer (one shop per machine).
  - "prints the progress meter when piped": `curl http://localhost:3000/v1/products/3 | jq -r .name` prints the name and the meter on stderr; with `-s`, stderr is empty.
  - "-v and the error forms".
  - "/usr/bin/curl is on the machine" (`which curl`).
- [ ] **Step 2: Run** `pnpm vitest run packages/shell/src/commands/curl.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** Step 2's command, then `pnpm vitest run packages/shell`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(shell): curl talks to the shop API through nginx`.

### Task 9: Lesson 19, SSH

**Files:**
- Create: `content/linux/ssh/lesson.ts`
- Modify: `content/index.ts`, `content/linux/linux.content.test.ts` (written list gains `ssh`)

The lesson uses `start: { machine: "laptop" }`.

Ten walk steps:
1. concept, key pair.
2. `ls -l ~/.ssh` and the public key.
3. `ssh shop-server` + `hostname` (ends on the server).
4. predict: `ssh shop-server 'cat ~/shop/data/orders.csv' | wc -l`. Which machine counts? Answer: the laptop.
5. `ssh-keygen -t ed25519 -f ~/.ssh/ci -N '' -C ci@laptop`.
6. `ssh-copy-id -i ~/.ssh/ci.pub shop-server`.
7. watch-out: `chmod 644 ~/.ssh/id_ed25519` + `ssh shop-server hostname` → UNPROTECTED, exit 255.
8. `scp shop-server:~/shop/data/orders.csv ~/Downloads/` + `ls ~/Downloads`.
9. pattern: a `Host shop` block in ~/.ssh/config with a heredoc, then `ssh shop whoami`.
10. watch-out: `ssh dev@api.tintelix.app hostname` + `yes`, which shows the host key prompt for a name ssh hasn't met.

Four tasks, each checked so that no walk step passes it:
- `remote-count` (output): `ssh shop-server 'wc -l < ~/shop/data/customers.csv'`.
- `download` (files `~/Downloads/products.csv`): `scp shop-server:~/shop/data/products.csv ~/Downloads/`.
- `new-key` (files `shop-server:~/.ssh/authorized_keys`, `~/.ssh/ci.pub`): `ssh-keygen -q -t ed25519 -f ~/.ssh/deploy -N '' && ssh-copy-id -i ~/.ssh/deploy.pub shop-server`. It uses `deploy`, not the walk's `ci`.
- `prod-alias` (script, paths `~/.ssh/config`, probes `ssh prod whoami` and `ssh prod hostname`): `printf 'Host prod\n  HostName 198.51.100.24\n  User dev\n' >> ~/.ssh/config`.

- [ ] **Step 1: Write the lesson and add `ssh` to the written list; run** `pnpm vitest run content/linux`. Expected: PASS. The content checks run every step and starter on a fresh laptop. Fix any claim the run disagrees with by changing the words, never the shell.
- [ ] **Step 2: Commit** `feat(content): Linux lesson 19, SSH`.

### Task 10: Lesson 20, network tools

**Files:**
- Create: `content/linux/network-tools/lesson.ts`
- Modify: `content/index.ts`, `content/linux/linux.content.test.ts` (written list complete; title "has written all 20 lessons")

The lesson starts on the server. Ten walk steps:
1. concept: up, listening, answering.
2. `ping -c 4 1.1.1.1`.
3. watch-out: `ping -c 2 10.0.1.99`, exit 1.
4. `ss -tln`.
5. predict: which listener only this machine can reach (127.0.0.1:3000).
6. `sudo ss -tlnp`.
7. `curl http://localhost:3000/v1/products/3`.
8. `curl -i http://localhost/v1/products/3`.
9. watch-out: `sudo systemctl stop shop-api` + `curl -i http://localhost/v1/products/3`, which gives 502.
10. pattern: `curl -s -o /dev/null -w '%{http_code}\n' http://localhost/v1/products`.

Also the netstat sentence in step 4's body.

Four tasks:
- `product-5` (output): `curl -s http://localhost:3000/v1/products/5`.
- `status-404` (output): `curl -s -o /dev/null -w '%{http_code}\n' http://localhost/v1/products/999`.
- `save-products` (files `~/products.json`): `curl -s -o ~/products.json http://localhost:3000/v1/products`.
- `count-listeners` (output): `ss -tln | tail -n +2 | wc -l`.

- [ ] **Step 1: Write the lesson; run** `pnpm vitest run content/linux`. Expected: PASS.
- [ ] **Step 2: Commit** `feat(content): Linux lesson 20, network tools`.

### Task 11: Smoke

**Files:**
- Modify: `apps/web/e2e/lesson_smoke.py`. `linux_subject` now expects "20 open" and "20 of 20". Add a new flow `linux_module6`:
  - lesson 19's walkthrough step 3 ends at `dev@shop-server`;
  - a task terminal runs `ssh shop-server`, `exit` returns to `dev@laptop`;
  - `scp` solves the download task;
  - lesson 20's `curl -i` step shows `HTTP/1.1 200 OK`.

- [ ] **Step 1: Run** the dev server and `python3 /tmp/smk/run.py http://localhost:3123 linux_subject linux_module6`. Expected: FAIL before the flow is written, then `ok` for both.
- [ ] **Step 2: Commit** `test(web): smoke-check Linux lessons 19–20`.

## Closing checks

- `timeout 590 pnpm vitest run` → exit 0.
- `pnpm -w run lint` → 0, and `pnpm typecheck` → 0.
- `(cd apps/web && timeout 580 npx next build)` → 0.
- Smoke: `linux_subject linux_walkthrough linux_tasks linux_module1 linux_module2 linux_module3 linux_module4 linux_module5 linux_module6 api_subject sql_subject` → all ok.
