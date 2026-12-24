import type { Part } from "../args";
import { CPUS, cpuTime, MEM_KB, type Proc } from "../procs";
import { compileGrep } from "../regex";
import type { Command, CommandContext } from "./types";

const WIDTH = 80;
const pad2 = (n: number) => String(n).padStart(2, "0");
const hm = (t: number) => {
  const d = new Date(t * 1000);
  return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
};
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** START and STIME: the time within a day, then the month and day. */
const started = (p: Proc, now: number) => {
  if (now - p.start < 86400) return hm(p.start);
  const d = new Date(p.start * 1000);
  return `${MON[d.getUTCMonth()]}${pad2(d.getUTCDate())}`;
};
/** Clock-style CPU time: [D-]HH:MM:SS. */
const hms = (sec: number) => {
  const s = Math.floor(sec);
  const days = Math.floor(s / 86400);
  const body = `${pad2(Math.floor((s % 86400) / 3600))}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}`;
  return days ? `${days}-${body}` : body;
};
/** BSD-style CPU time: M:SS. */
const msec = (sec: number) => `${Math.floor(sec / 60)}:${pad2(Math.floor(sec) % 60)}`;
const elapsed = (sec: number) => {
  const s = Math.floor(sec);
  const [d, h, m, x] = [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60];
  return `${d ? `${d}-` : ""}${d || h ? `${pad2(h)}:` : ""}${pad2(m)}:${pad2(x)}`;
};
/** ps computes %CPU and %MEM in tenths, rounded down. */
const tenths = (n: number) => {
  const t = Math.floor(n * 10 + 1e-9) / 10;
  return t >= 100 ? String(Math.floor(t)) : t.toFixed(1);
};
const pcpu = (p: Proc, now: number) => (now > p.start ? (cpuTime(p, now) * 100) / (now - p.start) : 0);
const pmem = (p: Proc) => (p.rss * 100) / MEM_KB;

/** The processes as ps and top see them: the table, plus ps (or top) itself and its pipeline. */
export function snapshot(ctx: CommandContext, self: string): Proc[] {
  const sh = ctx.shell;
  const procs = [...sh.procs.values()];
  const now = sh.now;
  const shellPid = ctx.shell.shellPid;
  const extra = (ctx.pipeline ?? [{ pid: ctx.pid ?? sh.nextPid, argv: [self] }]).map(({ pid, argv }): Proc => {
    const me = pid === (ctx.pid ?? sh.nextPid);
    const name = argv[0] ?? self;
    const shown = name === "grep" || name === "ls" ? [name, "--color=auto", ...argv.slice(1)] : argv;
    const sizes: Record<string, [number, number]> = { ps: [8592, 4836], top: [12164, 5888], grep: [6544, 2304] };
    const [vsz, rss] = sizes[name] ?? [5480, 1920];
    return {
      pid,
      ppid: shellPid,
      user: sh.user,
      args: shown.join(" "),
      comm: name.split("/").pop()!.slice(0, 15),
      tty: "pts/0",
      state: me ? "R" : "S",
      flags: "+",
      start: now,
      cpu: 0,
      at: now,
      share: 0,
      vsz,
      rss,
      shr: Math.floor(rss * 0.7),
      nice: 0,
      reaction: "exit",
    };
  });
  return [...procs, ...extra].sort((a, b) => a.pid - b.pid);
}

type Col = { head: string; width: number; left?: boolean; get: (p: Proc, now: number) => string };
const COLS: Record<string, Col> = {
  pid: { head: "PID", width: 7, get: (p) => String(p.pid) },
  ppid: { head: "PPID", width: 7, get: (p) => String(p.ppid) },
  user: { head: "USER", width: 8, left: true, get: (p) => p.user },
  stat: { head: "STAT", width: 4, left: true, get: (p) => p.state + p.flags },
  "%cpu": { head: "%CPU", width: 4, get: (p, now) => tenths(pcpu(p, now)) },
  "%mem": { head: "%MEM", width: 4, get: (p) => tenths(pmem(p)) },
  vsz: { head: "VSZ", width: 6, get: (p) => String(p.vsz) },
  rss: { head: "RSS", width: 5, get: (p) => String(p.rss) },
  tty: { head: "TT", width: 8, left: true, get: (p) => p.tty },
  start: {
    head: "STARTED",
    width: 8,
    get: (p, now) => {
      if (now - p.start >= 86400) return started(p, now).replace(/(\d+)$/, " $1");
      const d = new Date(p.start * 1000);
      return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}`;
    },
  },
  stime: { head: "STIME", width: 5, get: (p, now) => started(p, now) },
  time: { head: "TIME", width: 8, get: (p, now) => hms(cpuTime(p, now)) },
  etime: { head: "ELAPSED", width: 11, get: (p, now) => elapsed(now - p.start) },
  comm: { head: "COMMAND", width: 15, left: true, get: (p) => p.comm },
  cmd: { head: "CMD", width: 27, left: true, get: (p) => p.args },
  args: { head: "COMMAND", width: 27, left: true, get: (p) => p.args },
  nice: { head: "NI", width: 3, get: (p) => String(p.nice) },
  ni: { head: "NI", width: 3, get: (p) => String(p.nice) },
};
const ALIASES: Record<string, string> = { pcpu: "%cpu", pmem: "%mem", command: "args", ucmd: "comm", ucomm: "comm", tname: "tty", tt: "tty", start_time: "stime", s: "stat", state: "stat", euser: "user", uname: "user", lstart: "start" };

/** A table of processes in ps's layout: right-aligned numbers, left-aligned names, the last column unpadded. */
function table(rows: Proc[], cols: { key: string; col: Col; head: string }[], now: number, header: boolean): string[] {
  const out: string[] = [];
  // A right-aligned column keeps its width even at the end of the line; a left-aligned last one isn't padded.
  const cell = (c: { col: Col }, text: string, last: boolean) => (c.col.left ? (last ? text : text.padEnd(c.col.width)) : text.padStart(c.col.width));
  if (header && cols.some((c) => c.head)) out.push(cols.map((c, i) => cell(c, c.head, i === cols.length - 1)).join(" ").trimEnd());
  for (const p of rows) out.push(cols.map((c, i) => cell(c, c.col.get(p, now), i === cols.length - 1)).join(" "));
  return out;
}

const FORMATS = {
  basic: ["pid", "tty:TTY", "time", "comm:CMD"],
  full: ["user:UID", "pid", "ppid", "c", "stime", "tty:TTY", "time", "args:CMD"],
  bsdUser: ["user", "pid", "%cpu", "%mem", "vsz", "rss", "tty:TTY", "stat", "bsdstart", "bsdtime", "args"],
  bsd: ["pid", "tty:TTY", "stat", "bsdtime", "args"],
};
const EXTRA: Record<string, Col> = {
  c: { head: "C", width: 2, get: (p, now) => String(Math.floor(pcpu(p, now))) },
  bsdstart: { head: "START", width: 5, get: (p, now) => started(p, now) },
  bsdtime: { head: "TIME", width: 6, get: (p, now) => msec(cpuTime(p, now)) },
};

/** A ps format list, `pid,user=` style: each key, with a header of its own after `=`. */
function columns(spec: string[]): { key: string; col: Col; head: string }[] | string {
  const out: { key: string; col: Col; head: string }[] = [];
  for (const item of spec) {
    const [rawKey, head] = item.includes("=") ? [item.slice(0, item.indexOf("=")), item.slice(item.indexOf("=") + 1)] : item.includes(":") ? item.split(":") : [item, undefined];
    const key = ALIASES[rawKey!.toLowerCase()] ?? rawKey!.toLowerCase();
    const col = COLS[key] ?? EXTRA[key];
    if (!col) return key;
    out.push({ key, col, head: head ?? col.head });
  }
  return out;
}

const SORT: Record<string, (p: Proc, now: number) => number | string> = {
  pid: (p) => p.pid,
  ppid: (p) => p.ppid,
  "%cpu": (p, now) => pcpu(p, now),
  pcpu: (p, now) => pcpu(p, now),
  "%mem": (p) => p.rss,
  pmem: (p) => p.rss,
  rss: (p) => p.rss,
  rssize: (p) => p.rss,
  vsz: (p) => p.vsz,
  user: (p) => p.user,
  comm: (p) => p.comm,
  cmd: (p) => p.args,
  args: (p) => p.args,
  time: (p, now) => cpuTime(p, now),
  start_time: (p) => p.start,
  etime: (p) => -p.start,
};

const psLabels = (words: string[]): Part[] =>
  words.map((w, i) => {
    const prev = words[i - 1];
    const notes: Record<string, string> = {
      aux: "a: every user's, u: with user, CPU and memory columns, x: also those with no terminal",
      ax: "every process, terminal or not",
      "-e": "every process",
      "-ef": "every process, full format: parents and start times",
      "-f": "full format: UID, PPID, start time and the whole command",
      "-u": "processes of this user",
      "-p": "processes with these PIDs",
      "-C": "processes with this name",
      "-o": "the columns to show",
    };
    if (prev && ["-u", "-p", "-C", "-o", "--sort"].includes(prev)) return { text: w, role: "operand", label: prev === "-o" ? "columns" : prev === "--sort" ? "sort key" : "value", note: `for ${prev}` };
    if (w.startsWith("--sort")) return { text: w, role: "option", label: "option", note: "sort by these columns; - before one means biggest first" };
    return { text: w, role: "option", label: w.startsWith("-") || /^[auxf]+$/.test(w) ? "options" : "argument", note: notes[w] ?? "" };
  });

const ps: Command = {
  name: "ps",
  summary: "lists running processes: just your terminal's, or every one with aux or -ef",
  spec: { raw: true, labels: psLabels },
  run(ctx, _flags, words) {
    const sh = ctx.shell;
    const now = sh.now;
    let bsd = "";
    let all = false;
    let full = false;
    let header = true;
    const users: string[] = [];
    const pids: number[] = [];
    const names: string[] = [];
    let format: string[] | null = null;
    let sort: string[] = [];
    // w widens a terminal's lines to 132 columns, ww (or w twice anywhere) to whole lines.
    let wide = 0;
    const bad = (msg: string) => {
      ctx.err(`error: ${msg}\n\nUsage:\n ps [options]\n\n Try 'ps --help <simple|list|output|threads|misc|all>'\n  or 'ps --help <s|l|o|t|m|a>'\n for additional help text.\n\nFor more details see ps(1).\n`);
      return 1;
    };
    for (let i = 0; i < words.length; i++) {
      const w = words[i]!;
      const value = () => words[++i];
      if (/^[auxfwh]+$/.test(w)) {
        bsd += w;
        wide += w.split("w").length - 1;
      }
      else if (w.startsWith("--sort")) sort = (w.includes("=") ? w.slice(7) : (value() ?? "")).split(",");
      else if (w === "--no-headers" || w === "--no-heading") header = false;
      else if (/^-[A-Za-z]+$/.test(w)) {
        for (let k = 1; k < w.length; k++) {
          const c = w[k]!;
          const rest = w.slice(k + 1);
          const take = () => (rest ? ((k = w.length), rest) : value());
          if (c === "w") wide++;
          else if (c === "e" || c === "A") all = true;
          else if (c === "f") full = true;
          else if (c === "u" || c === "U") users.push(...(take() ?? "").split(","));
          else if (c === "p") pids.push(...(take() ?? "").split(",").map(Number));
          else if (c === "C") names.push(...(take() ?? "").split(","));
          else if (c === "o") (format ??= []).push(...(take() ?? "").split(","));
          else return bad("unsupported option (BSD syntax)");
        }
      } else if (/^\d+$/.test(w)) pids.push(Number(w));
      else return bad(`unknown user-defined format specifier "${w}"`);
    }
    const rows = snapshot(ctx, "ps").filter((p) => {
      const picked = users.length || pids.length || names.length;
      if (picked) return users.includes(p.user) || pids.includes(p.pid) || names.includes(p.comm);
      if (all || (bsd.includes("a") && bsd.includes("x"))) return true;
      if (bsd.includes("x")) return p.user === sh.user;
      if (bsd.includes("a")) return p.tty !== "?";
      return p.tty === "pts/0" && p.user === sh.user;
    });
    for (const key of [...sort].reverse()) {
      const desc = key.startsWith("-");
      const get = SORT[key.replace(/^[-+]/, "").toLowerCase()];
      if (!get) return bad(`unknown sort specifier`);
      rows.sort((a, b) => {
        const [x, y] = [get(a, now), get(b, now)];
        const c = x < y ? -1 : x > y ? 1 : 0;
        return desc ? -c : c;
      });
    }
    const spec = format ?? (bsd.includes("u") ? FORMATS.bsdUser : bsd ? FORMATS.bsd : full ? FORMATS.full : FORMATS.basic);
    const cols = columns(spec);
    if (typeof cols === "string") return bad(`unknown user-defined format specifier "${cols}"`);
    // A format given with -o has no header when every column's header is empty.
    const show = header && (format === null || cols.some((c) => c.head !== ""));
    const width = !ctx.tty || wide >= 2 ? Infinity : wide ? 132 : WIDTH;
    const out = table(rows, cols, now, show).map((l) => l.slice(0, width));
    ctx.out(out.map((l) => `${l}\n`).join(""));
    return rows.length ? 0 : 1;
  },
};

const pgrep: Command = {
  name: "pgrep",
  summary: "prints the PIDs of processes whose name matches a pattern",
  spec: {
    flags: { l: "show the name too", a: "show the whole command line", f: "match the whole command line, not just the name", x: "the name must match exactly", c: "count them instead" },
    values: { u: "only this user's processes" },
    long: { "list-name": "l", "list-full": "a", full: "f", exact: "x", count: "c", euid: "u" },
    operand: { label: "pattern", note: () => "an extended regular expression" },
  },
  run(ctx, flags, operands, values) {
    const found = matching(ctx, "pgrep", flags, operands, values);
    if (typeof found === "number") return found;
    if (flags.has("c")) ctx.out(`${found.length}\n`);
    else for (const p of found) ctx.out(`${p.pid}${flags.has("a") ? ` ${p.args.replace(/^\[(.*)\]$/, "$1")}` : flags.has("l") ? ` ${p.comm}` : ""}\n`);
    return found.length ? 0 : 1;
  },
};

/** The processes pgrep and pkill pick, or the exit status of a mistake. */
export function matching(ctx: CommandContext, cmd: string, flags: Set<string>, operands: string[], values: Map<string, string>): Proc[] | number {
  const users = values.get("u")?.split(",");
  if (!operands.length && !users) {
    ctx.err(`${cmd}: no matching criteria specified\nTry \`${cmd} --help' for more information.\n`);
    return 2;
  }
  const re = operands.length ? compileGrep([operands.join(" ")], { extended: true, fixed: false, ignoreCase: false, word: false, line: flags.has("x") }) : null;
  if (typeof re === "string") {
    ctx.err(`${cmd}: ${re}\n`);
    return 2;
  }
  return snapshot(ctx, cmd).filter((p) => {
    if (p.pid === (ctx.pid ?? ctx.shell.nextPid)) return false;
    if (users && !users.includes(p.user)) return false;
    if (!re) return true;
    re.lastIndex = 0;
    return re.test(flags.has("f") ? p.args : p.comm);
  });
}

const f1 = (n: number) => n.toFixed(1);
/** top's TIME+: minutes, seconds and hundredths. */
const timePlus = (sec: number) => `${Math.floor(sec / 60)}:${pad2(Math.floor(sec) % 60)}.${pad2(Math.floor((sec * 100) % 100 + 1e-6))}`;

const top: Command = {
  name: "top",
  summary: "shows the busiest processes; this practice shell prints one screen",
  spec: {
    flags: { b: "batch: print instead of redrawing" },
    values: { n: "how many screens to print", u: "only this user's processes", o: "the column to sort by", w: "the width" },
    operand: { label: "argument" },
  },
  run(ctx, flags, _operands, values) {
    const sh = ctx.shell;
    const now = sh.now;
    const rows = snapshot(ctx, "top").map((p) => ({ p, cpu: p.state === "T" ? 0 : p.share * 100 }));
    const busy = rows.reduce((n, r) => n + r.cpu, 0) / CPUS;
    const up = Math.floor((now - (1793527200 - 13680)) / 60);
    const days = Math.floor(up / 1440);
    const upText = `${days ? `${days} day${days === 1 ? "" : "s"}, ` : ""}${String(Math.floor((up % 1440) / 60)).padStart(2)}:${pad2(up % 60)}`;
    const load = busy > 25 ? "1.00, 0.98, 0.82" : "0.05, 0.31, 0.60";
    const count = (s: string) => rows.filter((r) => r.p.state === s).length;
    const running = count("R");
    const stopped = count("T");
    const sy = 0.3;
    const si = busy > 25 ? 0.2 : 0.0;
    const used = 284.6 + rows.reduce((n, r) => n + r.p.rss, 0) / 1024;
    const cache = 353.3;
    const lines = [
      `top - ${new Date(now * 1000).toISOString().slice(11, 19)} up ${upText},  1 user,  load average: ${load}`,
      `Tasks:${String(rows.length).padStart(4)} total,${String(running).padStart(4)} running,${String(rows.length - running - stopped).padStart(4)} sleeping,${String(stopped).padStart(4)} stopped,   0 zombie`,
      `%Cpu(s):${[busy, sy, 0, 100 - busy - sy - si, 0, 0, si, 0].map((n, i) => `${f1(n).padStart(5)} ${["us", "sy", "ni", "id", "wa", "hi", "si", "st"][i]}`).join(",")} `,
      `MiB Mem :${f1(1967.8).padStart(9)} total,${f1(1967.8 - used - cache).padStart(9)} free,${f1(used).padStart(9)} used,${f1(cache).padStart(9)} buff/cache     `,
      `MiB Swap:${f1(0).padStart(9)} total,${f1(0).padStart(9)} free,${f1(0).padStart(9)} used.${f1(1967.8 - used).padStart(9)} avail Mem `,
      "",
      "    PID USER      PR  NI    VIRT    RES    SHR S  %CPU  %MEM     TIME+ COMMAND",
    ];
    const user = values.get("u");
    const key = (values.get("o") ?? "%CPU").replace(/^[+-]/, "").toUpperCase();
    const by: Record<string, (r: (typeof rows)[number]) => number> = { "%CPU": (r) => r.cpu, "%MEM": (r) => r.p.rss, RES: (r) => r.p.rss, PID: (r) => -r.p.pid, "TIME+": (r) => cpuTime(r.p, now) };
    const order = by[key] ?? by["%CPU"]!;
    const picked = rows.filter((r) => !user || r.p.user === user).sort((a, b) => order(b) - order(a) || a.p.pid - b.p.pid);
    const width = ctx.tty ? WIDTH - 1 : Infinity;
    for (const { p, cpu } of picked) {
      const head = `${String(p.pid).padStart(7)} ${p.user.padEnd(8)} ${String(20 + p.nice).padStart(3)} ${String(p.nice).padStart(3)} ${String(p.vsz).padStart(7)} ${String(p.rss).padStart(6)} ${String(p.shr).padStart(6)} ${p.state} ${f1(cpu).padStart(5)} ${f1(pmem(p)).padStart(5)} ${timePlus(cpuTime(p, now)).padStart(9)} `;
      const room = width - head.length;
      lines.push(head + (p.comm.length > room ? `${p.comm.slice(0, room - 1)}+` : p.comm));
    }
    const batch = flags.has("b");
    const shown = batch ? lines : lines.slice(0, 24);
    ctx.out(shown.map((l) => `${l}\n`).join(""));
    if (!batch) ctx.note("top keeps redrawing this screen every 3 seconds until you press q; the practice shell prints it once. top -b -n 1 prints every process.");
    return 0;
  },
};

export const PS: Command[] = [ps, pgrep, top];
