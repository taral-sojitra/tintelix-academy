/**
 * cron for the practice machine: crontab lines parsed as Vixie cron (Debian's cron 3.0) parses them, and the daemon
 * that fires matching jobs for every minute the clock passes, through /bin/sh as the job's user.
 */
import type { CommandContext } from "./commands/types";
import { runLines } from "./script";
import type { Shell } from "./shell";
import { accounts } from "./users";

export type Field = "minute" | "hour" | "day-of-month" | "month" | "day-of-week";
export interface Schedule {
  sets: Set<number>[];
  /** Whether day of month and day of week were *, which decides how they combine. */
  domStar: boolean;
  dowStar: boolean;
}
export type CronLine = { kind: "blank" } | { kind: "env"; name: string; value: string } | { kind: "job"; schedule: Schedule | null; user?: string; command: string } | { kind: "error"; what: string; lastToken: boolean };

const FIELDS: [Field, number, number, string[]?][] = [
  ["minute", 0, 59],
  ["hour", 0, 23],
  ["day-of-month", 1, 31],
  ["month", 1, 12, ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]],
  ["day-of-week", 0, 7, ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]],
];
const SPECIAL: Record<string, string> = { "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "@monthly": "0 0 1 * *", "@weekly": "0 0 * * 0", "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@hourly": "0 * * * *" };

/** One field: lists, ranges, steps, * and names; null when it isn't valid. */
function field(text: string, min: number, max: number, names?: string[]): Set<number> | null {
  const out = new Set<number>();
  const num = (s: string) => {
    const i = names?.indexOf(s.toLowerCase()) ?? -1;
    if (i >= 0) return i + (min === 1 ? 1 : 0);
    return /^\d+$/.test(s) ? Number(s) : NaN;
  };
  for (const part of text.split(",")) {
    const m = /^([^/]+)(?:\/(\d+))?$/.exec(part);
    if (!m) return null;
    const step = m[2] === undefined ? 1 : Number(m[2]);
    if (step < 1) return null;
    let lo: number;
    let hi: number;
    if (m[1] === "*") [lo, hi] = [min, max];
    else if (m[1]!.includes("-")) [lo, hi] = m[1]!.split("-").map(num) as [number, number];
    else {
      lo = num(m[1]!);
      hi = m[2] === undefined ? lo : max;
    }
    if (!(lo >= min && hi <= max && lo <= hi)) return null;
    for (let v = lo; v <= hi; v += step) out.add(v);
  }
  return out;
}

/** Reads one crontab line; `withUser` for /etc/crontab and /etc/cron.d, whose lines name a user after the time. */
export function parseCronLine(raw: string, withUser: boolean): CronLine {
  const line = raw.trim();
  if (!line || line.startsWith("#")) return { kind: "blank" };
  const env = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
  if (env) return { kind: "env", name: env[1]!, value: env[2]!.replace(/^(["'])(.*)\1$/, "$2") };
  let tokens = line.split(/\s+/);
  let spec: string[];
  if (tokens[0]!.startsWith("@")) {
    if (tokens[0] === "@reboot") return { kind: "job", schedule: null, ...rest(tokens.slice(1), withUser) };
    const expanded = SPECIAL[tokens[0]!];
    if (!expanded) return { kind: "error", what: "bad time specifier", lastToken: tokens.length === 1 };
    spec = expanded.split(" ");
    tokens = tokens.slice(1);
  } else {
    spec = tokens.slice(0, 5);
    tokens = tokens.slice(5);
  }
  const sets: Set<number>[] = [];
  for (const [i, [name, min, max, names]] of FIELDS.entries()) {
    const s = spec[i] === undefined ? null : field(spec[i]!, min, max, names);
    if (!s) return { kind: "error", what: `bad ${name}`, lastToken: spec.length <= i + 1 && !tokens.length };
    sets.push(s);
  }
  // Sunday is both 0 and 7.
  if (sets[4]!.has(7)) sets[4]!.add(0);
  return { kind: "job", schedule: { sets, domStar: spec[2] === "*", dowStar: spec[4] === "*" }, ...rest(tokens, withUser) };
}

function rest(tokens: string[], withUser: boolean): { user?: string; command: string } {
  return withUser ? { user: tokens[0] ?? "", command: tokens.slice(1).join(" ") } : { command: tokens.join(" ") };
}

/** Whether a schedule fires at minute `t` (epoch seconds, UTC). */
export function matches(s: Schedule, t: number): boolean {
  const d = new Date(t * 1000);
  const [min, hour, dom, mon, dow] = [d.getUTCMinutes(), d.getUTCHours(), d.getUTCDate(), d.getUTCMonth() + 1, d.getUTCDay()];
  if (!s.sets[0]!.has(min) || !s.sets[1]!.has(hour) || !s.sets[3]!.has(mon)) return false;
  // When both day fields are restricted, either may match; otherwise both must.
  const byDom = s.sets[2]!.has(dom);
  const byDow = s.sets[4]!.has(dow);
  return !s.domStar && !s.dowStar ? byDom || byDow : byDom && byDow;
}

export const SPOOL = "/var/spool/cron/crontabs";

/** The crontab text's errors, as crontab reports them: `"FILE":N: bad minute`. */
export function crontabErrors(text: string, label: string): string[] {
  const out: string[] = [];
  text.split("\n").forEach((line, i) => {
    const parsed = parseCronLine(line, false);
    if (parsed.kind === "error") out.push(`"${label}":${i + (parsed.lastToken ? 1 : 0)}: ${parsed.what}`);
  });
  return out;
}

/** Starts cron: every minute the clock passes, it reads the crontabs fresh and runs the jobs that match. */
export function startCron(sh: Shell): void {
  sh.onMinute((t) => {
    if (sh.systemd.units.get("cron.service")?.active !== "active") return;
    const root = { uid: 0, gids: [0] };
    const sources: { text: string; withUser: boolean; owner?: string }[] = [];
    const read = (path: string) => {
      const r = sh.fs.read(path, root);
      return r.ok ? r.content : null;
    };
    const system = read("/etc/crontab");
    if (system !== null) sources.push({ text: system, withUser: true });
    for (const dir of ["/etc/cron.d", SPOOL]) {
      const listed = sh.fs.list(dir, root);
      if (!listed.ok) continue;
      for (const [name, node] of listed.entries) {
        if (node.kind !== "file" || !/^[A-Za-z0-9_-]+$/.test(name)) continue;
        const text = read(`${dir}/${name}`);
        if (text !== null) sources.push(dir === SPOOL ? { text, withUser: false, owner: name } : { text, withUser: true });
      }
    }
    for (const src of sources) {
      const env = new Map<string, string>();
      for (const raw of src.text.split("\n")) {
        const line = parseCronLine(raw, src.withUser);
        if (line.kind === "env") env.set(line.name, line.value);
        if (line.kind !== "job" || !line.schedule || !matches(line.schedule, t)) continue;
        runJob(sh, t, line.user ?? src.owner!, line.command, env);
      }
    }
  });
}

/** Runs one job as cron does: /bin/sh -c in the user's home, cron's PATH, output mailed (or, with no MTA, dropped). */
function runJob(sh: Shell, t: number, user: string, entry: string, env: Map<string, string>): void {
  const acc = accounts(sh.fs);
  const uid = acc.uid(user);
  if (uid === undefined) return;
  // A % ends the command; what follows is its input, each further % a newline. \% is a plain %.
  const parts: string[] = [];
  let piece = "";
  for (let i = 0; i < entry.length; i++) {
    if (entry[i] === "\\" && entry[i + 1] === "%") {
      piece += "%";
      i++;
    } else if (entry[i] === "%") {
      parts.push(piece);
      piece = "";
    } else piece += entry[i];
  }
  parts.push(piece);
  const command = parts[0]!;
  const stdin = parts.slice(1).join("\n");
  const pid = sh.newPid();
  sh.newPid();
  let printed = "";
  const before = { user: sh.user, cwd: sh.cwd };
  const home = acc.home(user) ?? "/";
  sh.user = user;
  sh.cwd = home;
  sh.forcedUmask = 0o022;
  const ctx: CommandContext = {
    shell: sh,
    stdin,
    out: (s) => (printed += s),
    err: (s) => (printed += s),
    mark: (s) => (printed += s),
    note: () => {},
    tty: false,
    page: () => {},
  };
  try {
    sh.inChild({ kind: "dash", name: "/bin/sh", line: 1 }, false, () => {
      // cron starts a job afresh: none of the variables exported at the prompt, only its own and the crontab's.
      for (const k of sh.exported) sh.env.delete(k);
      sh.exported = new Set();
      for (const [k, v] of [["HOME", home], ["LOGNAME", user], ["USER", user], ["SHELL", "/bin/sh"], ["PATH", "/usr/bin:/bin"], ["PWD", home], ...env] as const) {
        sh.env.set(k, v);
        sh.exported.add(k);
      }
      runLines(sh, [command], "/bin/sh", ctx, true, false);
    });
  } finally {
    sh.user = before.user;
    sh.cwd = before.cwd;
    sh.forcedUmask = null;
  }
  sh.systemd.cronRun(t, pid, user, uid, entry, printed.length > 0);
}
