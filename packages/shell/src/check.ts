import type { ShellLesson, ShellTask } from "@tintelix/schema";
import { parseCronLine } from "./cron";
import { lsDate } from "./format";
import { signalName } from "./signals";
import type { Node } from "./fs";
import { createShell, type RunResult, type Shell } from "./shell";
import { accounts } from "./users";

export type ShellFeedback = { ok: true } | { ok: false; kind: "error" | "output" | "files" | "folder" | "processes" | "environment" | "script"; message: string; want?: string; got?: string };

const KIND = { file: "file", dir: "folder", link: "link" } as const;
const CRONTABS = "/var/spool/cron/crontabs/";

/**
 * A crontab by what cron does with it: when each job fires and what it runs. Spacing, comments, names
 * (mon-fri), lists (1,2,3) and ranges for the same times, Sunday as 0 or 7, and ~/ for the owner's home all count alike.
 */
function crontabMeaning(n: Node, home: string | undefined): string {
  return (n.content ?? "")
    .split("\n")
    .map((raw) => {
      const line = parseCronLine(raw, false);
      if (line.kind === "blank") return "";
      if (line.kind === "env") return `${line.name}=${line.value}`;
      if (line.kind === "error") return raw.trim().replace(/\s+/g, " ");
      const command = line.command.replace(/(^|\s)~\//g, (_, sp: string) => `${sp}${home ?? "~"}/`);
      if (!line.schedule) return `@reboot ${command}`;
      const { sets, domStar, dowStar } = line.schedule;
      const when = sets.map((set, i) => [...set].filter((v) => i !== 4 || v !== 7).sort((a, b) => a - b).join(",")).join(" ");
      return `${when} ${domStar} ${dowStar} ${command}`;
    })
    .filter(Boolean)
    .join("\n");
}
const CLASSES = [
  [6, "owner"],
  [3, "group"],
  [0, "others"],
] as const;
const SPECIAL = [
  [0o4000, "setuid"],
  [0o2000, "setgid"],
  [0o1000, "sticky"],
] as const;
const sentence = (s: string) => `${s[0]!.toUpperCase()}${s.slice(1)}.`;
const tilde = (path: string, home: string) => (path === home ? "~" : path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path);

/** The permission bits that differ, in words: "group can still read ~/shop/.env", "owner can't run it yet". */
function modeWords(got: Node, want: Node, shown: string): string[] {
  const verbs = got.kind === "dir" ? (["list", "add files to", "enter"] as const) : (["read", "change", "run"] as const);
  const out: string[] = [];
  for (const [shift, who] of CLASSES) {
    [4, 2, 1].forEach((bit, i) => {
      const g = ((got.mode >> shift) & bit) !== 0;
      const w = ((want.mode >> shift) & bit) !== 0;
      if (g && !w) out.push(`${who} can still ${verbs[i]} ${shown}`);
      if (!g && w) out.push(`${who} can't ${verbs[i]} ${shown} yet`);
    });
  }
  for (const [bit, name] of SPECIAL) {
    if (got.mode & bit && !(want.mode & bit)) out.push(`${shown} still has the ${name} bit`);
    if (!(got.mode & bit) && want.mode & bit) out.push(`${shown} doesn't have the ${name} bit yet`);
  }
  return out;
}

/** The first way a path differs between the learner's machine and the solution's, or null when it doesn't. */
function compare(mine: Shell, theirs: Shell, abs: string, shown: string, fresh: () => Shell): ShellFeedback | null {
  const got = mine.fs.lstat(abs);
  const want = theirs.fs.lstat(abs);
  const fail = (message: string, extra: { want?: string; got?: string } = {}): ShellFeedback => ({ ok: false, kind: "files", message, ...extra });
  if (!got && !want) return null;
  if (!got) return fail(`${shown} doesn't exist yet.`);
  if (!want) return fail(`${shown} still exists.`);
  if (got.kind !== want.kind) return fail(`${shown} is a ${KIND[got.kind]}; it should be a ${KIND[want.kind]}.`);
  if ((got.mode & 0o7777) !== (want.mode & 0o7777)) return fail(sentence(modeWords(got, want, shown).join("; ")));
  const [ga, wa] = [accounts(mine.fs), accounts(theirs.fs)];
  if (got.uid !== want.uid) return fail(`${shown} belongs to ${ga.name(got.uid)}; it should belong to ${wa.name(want.uid)}.`);
  if (got.gid !== want.gid) return fail(`${shown} is in group ${ga.group(got.gid)}; it should be in group ${wa.group(want.gid)}.`);
  if (got.kind === "link" && got.target !== want.target) return fail(`${shown} points to ${got.target}; it should point to ${want.target}.`);
  const same = abs.startsWith(CRONTABS) ? crontabMeaning(got, ga.home(abs.slice(CRONTABS.length))) === crontabMeaning(want, wa.home(abs.slice(CRONTABS.length))) : (got.content ?? "") === (want.content ?? "");
  if (got.kind === "file" && !same) return fail(`${shown} has different contents.`, { want: want.content ?? "", got: got.content ?? "" });
  // A file's time counts only as touched or not: both machines' clocks may have moved on by different amounts.
  if (got.kind === "file" && got.mtime !== want.mtime) {
    const before = fresh().fs.lstat(abs);
    const touched = (n: Node) => !before || n.mtime !== before.mtime;
    if (touched(got) !== touched(want)) {
      const [g, w] = [lsDate(got.mtime, mine.now), lsDate(want.mtime, theirs.now)];
      return fail(touched(want) ? `${shown} still shows ${g}; it should show ${w}.` : `${shown} shows ${g}; it should still show ${w}.`);
    }
  }
  return null;
}

type Seen = { user: string; args: string; pid: number; stopped: boolean; original: boolean };
const seen = (sh: Shell, base: Shell): Seen[] =>
  [...sh.procs.values()].map((p) => ({ user: p.user, args: p.args, pid: p.pid, stopped: p.state === "T", original: base.procs.get(p.pid)?.args === p.args }));
const key = (s: Seen) => `${s.user}|${s.args}|${s.original ? s.pid : "new"}|${s.stopped}`;

/** The first way the running processes or the services differ, by command and state rather than PID. */
function compareProcesses(mine: Shell, theirs: Shell, base: Shell): ShellFeedback {
  mine.settle();
  theirs.settle();
  const fail = (message: string): ShellFeedback => ({ ok: false, kind: "processes", message });
  const [a, b] = [seen(mine, base), seen(theirs, base)];
  const left = new Map<string, number>();
  for (const s of b) left.set(key(s), (left.get(key(s)) ?? 0) + 1);
  const extra: Seen[] = [];
  for (const s of a) {
    const n = left.get(key(s)) ?? 0;
    if (n) left.set(key(s), n - 1);
    else extra.push(s);
  }
  const missing = b.filter((s) => {
    const n = left.get(key(s)) ?? 0;
    if (n) left.set(key(s), n - 1);
    return n > 0;
  });
  for (const s of extra) {
    if (!s.original) return fail(`${s.args} was started again; it shouldn't have been.`);
    const twin = b.find((x) => x.original && x.pid === s.pid);
    if (twin) return fail(`${s.args} (PID ${s.pid}) is ${s.stopped ? "stopped; it should be running" : "still running; it should be stopped"}.`);
    if (b.some((x) => !x.original && x.args === s.args)) return fail(`${s.args} (PID ${s.pid}) hasn't been restarted.`);
    return fail(`${s.args} (PID ${s.pid}) is still running.`);
  }
  for (const s of missing) return fail(s.original ? `${s.args} (PID ${s.pid}) isn't running; it should be.` : `${s.args} isn't running yet.`);
  // A process both machines ended: KILL gives it no chance to tidy up, which is the difference TERM and KILL teach.
  for (const p of base.procs.values()) {
    const [mine9, theirs9] = [mine.endedBy.get(p.pid), theirs.endedBy.get(p.pid)];
    if (mine9 === undefined || theirs9 === undefined || (mine9 === 9) === (theirs9 === 9)) continue;
    return fail(
      theirs9 === 9
        ? `${p.args} (PID ${p.pid}) ${mine9 ? `ended on SIG${signalName(mine9) ?? mine9}` : "exited by itself"}, which lets it tidy up first; it should be killed outright, with SIGKILL.`
        : `${p.args} (PID ${p.pid}) was killed outright, with SIGKILL; it should be asked to stop, so it can tidy up first.`,
    );
  }
  for (const [name, u] of theirs.systemd.units) {
    const m = mine.systemd.units.get(name)!;
    if (m.active !== u.active) return fail(`${name} is ${m.active}; it should be ${u.active}.`);
    const [me, it] = [mine.systemd.enabled(m), theirs.systemd.enabled(u)];
    if (me !== it) return fail(`${name} is ${me}; it should be ${it}.`);
  }
  return { ok: true };
}

/** An environment task: each variable set or not, its value, and whether programs started from the shell see it. */
function compareVariables(mine: Shell, theirs: Shell, names: string[]): ShellFeedback {
  const fail = (message: string): ShellFeedback => ({ ok: false, kind: "environment", message });
  for (const n of names) {
    const [got, want] = [mine.env.get(n), theirs.env.get(n)];
    if (want === undefined) {
      if (got !== undefined) return fail(`${n} is still set; it should be unset.`);
      continue;
    }
    if (got === undefined) return fail(`${n} isn't set.`);
    if (got !== want) return fail(`${n} is ${got || "empty"}; it should be ${want || "empty"}.`);
    const [gx, wx] = [mine.exported.has(n), theirs.exported.has(n)];
    if (wx && !gx) return fail(`${n} is set but not exported, so programs you start won't see it.`);
    if (gx && !wx) return fail(`${n} is exported; it should stay in this shell.`);
  }
  return { ok: true };
}

/**
 * A script task: the learner's files (content, mode, owner) copied into a fresh machine, then each probe run there
 * and in the solution's machine; what it prints and its status must match, however the script is written.
 */
function compareScripts(mine: Shell, theirs: Shell, task: ShellTask, start: ShellLesson["start"] | undefined, home: string): ShellFeedback {
  const fail = (message: string, extra: { want?: string; got?: string } = {}): ShellFeedback => ({ ok: false, kind: "script", message, ...extra });
  const probe = createShell(start ?? {});
  for (const p of task.paths ?? []) {
    const abs = probe.fs.normalize(probe.cwd, p === "~" ? home : p.startsWith("~/") ? `${home}${p.slice(1)}` : p);
    const node = mine.fs.lstat(abs);
    if (!node || node.kind !== "file") return fail(`${p} doesn't exist yet.`);
    probe.fs.write(abs, node.content ?? "", { uid: 0, gids: [0] }, probe.now, { umask: 0 });
    const copy = probe.fs.lstat(abs)!;
    Object.assign(copy, { mode: node.mode, uid: node.uid, gid: node.gid });
  }
  for (const line of task.probes ?? []) {
    const [got, want] = [probe.run(line), theirs.run(line)];
    // A script that couldn't start (not executable, not found) says so before anything about its output.
    if ((got.exit === 126 || got.exit === 127) && got.exit !== want.exit) return fail(`\`${line}\` exits with ${got.exit}; it should exit with ${want.exit}.`, { got: got.stderr });
    if (got.stdout !== want.stdout) return fail(`\`${line}\` prints something else.`, { want: want.stdout, got: got.stdout });
    if (got.exit !== want.exit) return fail(`\`${line}\` exits with ${got.exit}; it should exit with ${want.exit}.`, got.stderr ? { got: got.stderr } : {});
    if (got.stderr !== want.stderr) return fail(`\`${line}\` prints other errors.`, { want: want.stderr, got: got.stderr });
  }
  return { ok: true };
}

/**
 * An output with each path it names written out in full from the folder it ran in, so `find .` from ~ and `find ~`
 * print the same thing: a word (or the part of one before a colon, as grep -r prints) that names an existing file.
 */
function fullPaths(sh: Shell, cwd: string, text: string): string {
  return text.replace(/(^|\s)([^\s:]+)/g, (all, space: string, word: string) => {
    const abs = sh.fs.normalize(cwd, word);
    return sh.fs.lstat(abs) ? `${space}${abs}` : all;
  });
}

/**
 * Checks a task after a command: the learner's machine against a fresh one that ran the solution, by the task's kind
 * (the Linux design, "Tasks and the checker"). `ref` lets a test hand in the solution's machine.
 */
export function checkShellTask(task: ShellTask, shell: Shell, last: RunResult | null, start?: ShellLesson["start"], ref?: Shell): ShellFeedback {
  if (!last) return { ok: false, kind: "output", message: "Run a command to check it." };
  let solved = ref;
  let theirs: RunResult | null = null;
  let ran: Shell | undefined;
  if (!solved) {
    solved = ran = createShell(start ?? {});
    theirs = solved.run(task.solution);
  }
  // ~ and relative task paths mean the lesson's starting user and folder, not wherever a root shell has taken the learner.
  let base: Shell | undefined;
  const fresh = () => (base ??= createShell(start ?? {}));
  const home = fresh().home();
  if (task.check === "output") {
    if (!theirs) {
      ran = createShell(start ?? {});
      theirs = ran.run(task.solution);
    }
    if (last.stdout === theirs.stdout) return { ok: true };
    if (fullPaths(shell, last.cwd, last.stdout) === fullPaths(ran!, theirs.cwd, theirs.stdout)) return { ok: true };
    if (last.exit !== 0 && !last.stdout) return { ok: false, kind: "error", message: `It printed: ${last.stderr.split("\n")[0] || "nothing"}` };
    return { ok: false, kind: "output", message: "The output isn't the one the task wants.", want: theirs.stdout, got: last.stdout };
  }
  if (task.check === "processes") return compareProcesses(shell, solved, fresh());
  if (task.check === "environment") return compareVariables(shell, solved, task.variables ?? []);
  if (task.check === "script") return compareScripts(shell, solved, task, start, home);
  if (task.check === "folder") {
    const real = (sh: Shell) => {
      const f = sh.fs.lookup(sh.cwd, sh.who());
      return f.ok ? f.real : sh.cwd;
    };
    return real(shell) === real(solved) ? { ok: true } : { ok: false, kind: "folder", message: `You're in ${tilde(shell.cwd, home)}. This task ends in another folder.` };
  }
  for (const p of task.paths ?? []) {
    // host:path is a file on another machine the lesson's machine reaches (the server, from the laptop).
    const remote = p.match(/^([a-z0-9.-]+):(.*)$/);
    if (remote) {
      const [mine, theirs, base] = [shell, solved, fresh()].map((sh) => sh.reach(remote[1]!)?.shell);
      if (!mine || !theirs || !base) continue;
      const there = base.home();
      const path = remote[2]!;
      const abs = base.fs.normalize(there, path === "~" ? there : path.startsWith("~/") ? `${there}${path.slice(1)}` : path);
      const diff = compare(mine, theirs, abs, p, () => base);
      if (diff) return diff;
      continue;
    }
    const abs = shell.fs.normalize(fresh().cwd, p === "~" ? home : p.startsWith("~/") ? `${home}${p.slice(1)}` : p);
    const diff = compare(shell, solved, abs, p, fresh);
    if (diff) return diff;
  }
  return { ok: true };
}
