import type { ShellLesson, ShellTask } from "@tintelix/schema";
import { lsDate } from "./format";
import type { Node } from "./fs";
import { createShell, type RunResult, type Shell } from "./shell";
import { accounts } from "./users";

export type ShellFeedback = { ok: true } | { ok: false; kind: "error" | "output" | "files" | "folder"; message: string; want?: string; got?: string };

const KIND = { file: "file", dir: "folder", link: "link" } as const;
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
  if (got.kind === "file" && (got.content ?? "") !== (want.content ?? "")) return fail(`${shown} has different contents.`, { want: want.content ?? "", got: got.content ?? "" });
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
  if (task.check === "folder") {
    const real = (sh: Shell) => {
      const f = sh.fs.lookup(sh.cwd, sh.who());
      return f.ok ? f.real : sh.cwd;
    };
    return real(shell) === real(solved) ? { ok: true } : { ok: false, kind: "folder", message: `You're in ${tilde(shell.cwd, home)}. This task ends in another folder.` };
  }
  for (const p of task.paths ?? []) {
    const abs = shell.fs.normalize(fresh().cwd, p === "~" ? home : p.startsWith("~/") ? `${home}${p.slice(1)}` : p);
    const diff = compare(shell, solved, abs, p, fresh);
    if (diff) return diff;
  }
  return { ok: true };
}
