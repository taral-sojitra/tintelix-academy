import { ago, longTime, shortTime, timespan, WANTS, type Entry, type Unit } from "../systemd";
import { cpuTime } from "../procs";
import type { Command, CommandContext } from "./types";

const WIDTH = 80;
/** systemctl cuts a process line at a terminal's width with an ellipsis, unless -l. */
const fit = (ctx: CommandContext, line: string, full: boolean) => (ctx.tty && !full && line.length > WIDTH ? `${line.slice(0, WIDTH - 1)}…` : line);
const journalPrefix = (e: Entry) => `${shortTime(e.t)} shop-server ${e.ident}[${e.pid}]: `;
const journalLine = (e: Entry) => `${journalPrefix(e)}${e.msg}`;
/** systemd's ellipsize_mem at 90%: keep the start, an ellipsis, and a little of the end. */
function ellipsize(text: string, width: number): string {
  if (text.length <= width) return text;
  const x = Math.floor(((width - 1) * 90 + 50) / 100);
  return `${text.slice(0, x)}…${text.slice(text.length - (width - x - 1))}`;
}
/** A journal line in systemctl status: the message shortened to fit the terminal. */
const statusJournalLine = (ctx: CommandContext, e: Entry, full: boolean) => (ctx.tty && !full ? journalPrefix(e) + ellipsize(e.msg, WIDTH - journalPrefix(e).length) : journalLine(e));

function statusLines(ctx: CommandContext, u: Unit, full: boolean): string[] {
  const sd = ctx.shell.systemd;
  const now = ctx.shell.now;
  const state = sd.enabled(u);
  const dot = u.active === "inactive" ? "○" : u.active === "failed" ? "×" : "●";
  const since = `since ${longTime(u.since)}; ${ago(now - u.since)}`;
  const active = {
    active: `active (running) ${since}`,
    inactive: u.last ? `inactive (dead) ${since}` : "inactive (dead)",
    failed: `failed (Result: signal) ${since}`,
    activating: `activating (auto-restart) (Result: signal) ${since}`,
  }[u.active];
  const out = [
    `${dot} ${u.name} - ${u.description}`,
    `     Loaded: loaded (${u.path}; ${state}${state === "static" ? "" : "; preset: enabled"})`,
    `     Active: ${active}`,
    ...u.docs.map((d, i) => `${i ? "             " : "       Docs: "}${d}`),
  ];
  const procs = sd.procs(u);
  if (u.active === "active" && u.main !== undefined) {
    const main = ctx.shell.procs.get(u.main);
    const cpu = procs.reduce((n, p) => n + cpuTime(p, now), 0);
    out.push(`   Main PID: ${u.main} (${main?.comm ?? ""})`, `      Tasks: ${u.tasks} (limit: 2275)`, `     Memory: ${u.memory} (peak: ${u.peak})`, `        CPU: ${timespan(cpu)}`, `     CGroup: /system.slice/${u.name}`);
    procs.forEach((p, i) => {
      // systemd quotes a command line a process rewrote into one string (nginx, postgres, sshd).
      const args = /: /.test(p.args) ? `"${p.args}"` : p.args;
      out.push(fit(ctx, `             ${i === procs.length - 1 ? "└─" : "├─"}${p.pid} ${args}`, full));
    });
  } else if (u.last) {
    out.push(`    Process: ${u.last.pid} ExecStart=${u.exec} (code=killed, signal=${u.last.signal})`, `   Main PID: ${u.last.pid} (code=killed, signal=${u.last.signal})`);
  }
  const lines = sd.journal.filter((e) => e.unit === u.name).slice(-10);
  if (lines.length) out.push("", ...lines.map((e) => statusJournalLine(ctx, e, full)));
  return out;
}

const MANAGE: Record<string, string> = { start: "start", stop: "stop", restart: "restart", reload: "reload", enable: "enable", disable: "disable" };

const systemctl: Command = {
  name: "systemctl",
  summary: "controls systemd: start, stop, restart and check services, or set them to start at boot",
  spec: {
    flags: { l: "don't cut long lines", q: "quiet", P: "don't use a pager", N: "also start or stop it now" },
    long: { full: "l", quiet: "q", "no-pager": "P", now: "N" },
    operand: {
      label: "argument",
      split: (word, index) =>
        index === 0
          ? [{ text: word, role: "operand", label: "action", note: { status: "show whether it runs, its processes and its last journal lines", start: "start it now", stop: "stop it now", restart: "stop it, then start it", enable: "start it at every boot", disable: "don't start it at boot", "is-active": "print whether it runs", "is-enabled": "print whether it starts at boot", cat: "print its unit file" }[word] ?? "" }]
          : [{ text: word, role: "operand", label: "unit", note: word.includes(".") ? "a unit" : `the unit ${word}.service` }],
    },
  },
  run(ctx, flags, operands) {
    const sh = ctx.shell;
    const sd = sh.systemd;
    const [verb, ...names] = operands;
    const full = flags.has("l");
    const root = sh.who().uid === 0;
    if (!verb) {
      ctx.err("This practice shell's systemctl takes an action: status, start, stop, restart, reload, enable, disable, is-active, is-enabled or cat.\n");
      return 1;
    }
    if (verb === "daemon-reload") return root ? 0 : (ctx.err("Failed to reload daemon: Interactive authentication required.\n"), 1);
    if (!["status", "is-active", "is-enabled", "cat", ...Object.keys(MANAGE)].includes(verb)) {
      ctx.err(`Unknown command verb '${verb}'.\n`);
      return 1;
    }
    if (!names.length) {
      if (verb === "status") {
        ctx.err("This practice shell's systemctl status needs a unit: systemctl status shop-api.\n");
        return 1;
      }
      ctx.err(`Too few arguments.\n`);
      return 1;
    }
    let status = 0;
    const full2 = (n: string) => (n.includes(".") ? n : `${n}.service`);
    if (verb in MANAGE && !root) {
      const unit = full2(names[0]!);
      if (verb === "enable" || verb === "disable") ctx.err(`Failed to ${verb} unit: Interactive authentication required.\n`);
      else ctx.err(`Failed to ${verb} ${unit}: Interactive authentication required.\nSee system logs and 'systemctl status ${unit}' for details.\n`);
      ctx.note(`Changing a service needs root. A real terminal asks for dev's password first (polkit); here, put sudo in front: sudo systemctl ${operands.join(" ")}`);
      return 1;
    }
    const outs: string[][] = [];
    for (const name of names) {
      const u = sd.find(name);
      const unit = full2(name);
      switch (verb) {
        case "status":
          if (!u) {
            ctx.err(`Unit ${unit} could not be found.\n`);
            status = 4;
          } else {
            outs.push(statusLines(ctx, u, full));
            if (u.active !== "active" && status === 0) status = 3;
          }
          break;
        case "is-active":
          ctx.out(`${u ? u.active : "inactive"}\n`);
          if (!u) status = 4;
          else if (u.active !== "active" && status === 0) status = 3;
          break;
        case "is-enabled": {
          if (!u) {
            ctx.out("not-found\n");
            status = 4;
            break;
          }
          const e = sd.enabled(u);
          ctx.out(`${e}\n`);
          if (e === "disabled" && status === 0) status = 1;
          break;
        }
        case "cat": {
          const file = u && sh.fs.lstat(u.path);
          if (!u || !file || file.kind !== "file") {
            ctx.err(`No files found for ${unit}.\n`);
            status = 1;
          } else outs.push([`# ${u.path}`, ...(file.content ?? "").replace(/\n$/, "").split("\n")]);
          break;
        }
        case "start":
        case "stop":
        case "restart":
        case "reload":
          if (!u) {
            ctx.err(`Failed to ${verb} ${unit}: Unit ${unit} ${verb === "stop" ? "not loaded" : "not found"}.\n`);
            status = 5;
            break;
          }
          if (verb === "reload") {
            if (u.name !== "nginx.service" && u.name !== "ssh.service") {
              ctx.err(`Failed to reload ${unit}: Job type reload is not applicable for unit ${unit}.\n`);
              status = 1;
            } else if (u.main !== undefined) sh.signal(u.main, 1, 0);
            break;
          }
          if (verb !== "start") sd.stop(u);
          if (verb !== "stop") sd.start(u);
          break;
        case "enable":
        case "disable": {
          if (!u || u.install !== "wants") {
            if (!u) ctx.err(verb === "disable" ? `Failed to disable unit, unit ${unit} does not exist.\n` : `Failed to enable unit: Unit file ${unit} does not exist.\n`);
            status = u ? 0 : 1;
            break;
          }
          const link = `${WANTS}/${u.name}`;
          const who = sh.who();
          if (verb === "enable" && !sh.fs.lstat(link)) {
            sh.fs.symlink(link, u.path, who, sh.now);
            ctx.err(`Created symlink ${link} → ${u.path}.\n`);
          }
          if (verb === "disable" && sh.fs.lstat(link)) {
            sh.fs.remove(link, who, sh.now, { dir: false });
            ctx.err(`Removed "${link}".\n`);
          }
          if (flags.has("N")) (verb === "enable" ? sd.start : sd.stop).call(sd, u);
          break;
        }
      }
    }
    if (outs.length) ctx.out(outs.map((o) => o.map((l) => `${l}\n`).join("")).join("\n"));
    return status;
  },
};

/** --since and --until: a date and time, today's time, today, yesterday, now, or N units ago. */
function when(text: string, now: number): number | null {
  const day = Math.floor(now / 86400) * 86400;
  const t = text.trim();
  if (t === "now") return now;
  if (t === "today") return day;
  if (t === "yesterday") return day - 86400;
  const ago = /^(\d+)\s*(s|sec|second|seconds|m|min|minute|minutes|h|hour|hours|d|day|days)\s+ago$/.exec(t) ?? /^-(\d+)(s|m|h|d)$/.exec(t);
  if (ago) return now - Number(ago[1]) * ({ s: 1, m: 60, h: 3600, d: 86400 }[ago[2]![0] as "s" | "m" | "h" | "d"] ?? 1);
  const full = /^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d)(?::(\d\d))?)?$/.exec(t);
  if (full) return Date.UTC(Number(full[1]), Number(full[2]) - 1, Number(full[3]), Number(full[4] ?? 0), Number(full[5] ?? 0), Number(full[6] ?? 0)) / 1000;
  const time = /^(\d\d):(\d\d)(?::(\d\d))?$/.exec(t);
  if (time) return day + Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3] ?? 0);
  return null;
}

const PRIO: Record<string, number> = { emerg: 0, alert: 1, crit: 2, err: 3, warning: 4, notice: 5, info: 6, debug: 7 };

const journalctl: Command = {
  name: "journalctl",
  summary: "prints systemd's journal: what services and the system logged",
  spec: {
    flags: { r: "newest first", f: "keep printing new lines", e: "jump to the end", b: "this boot only", x: "add explanations", P: "don't use a pager" },
    values: { u: "only this unit's lines", n: "only the last N lines", p: "only this priority and more urgent: err, warning, info", S: "only lines since this time", U: "only lines until this time" },
    repeat: ["u"],
    long: { unit: "u", lines: "n", reverse: "r", follow: "f", priority: "p", since: "S", until: "U", "no-pager": "P", boot: "b", "pager-end": "e" },
    operand: { label: "argument" },
  },
  run(ctx, flags, _operands, values) {
    const sh = ctx.shell;
    const sd = sh.systemd;
    let entries = sd.journal.slice();
    const units = values.get("u")?.split("\n");
    if (units) {
      const names = units.map((n) => sd.find(n)?.name ?? (n.includes(".") ? n : `${n}.service`));
      entries = entries.filter((e) => e.unit !== undefined && names.includes(e.unit));
    }
    for (const [key, keep] of [
      ["S", (e: Entry, t: number) => e.t >= t],
      ["U", (e: Entry, t: number) => e.t <= t],
    ] as const) {
      const v = values.get(key);
      if (v === undefined) continue;
      const t = when(v, sh.now);
      if (t === null) {
        ctx.err(`Failed to parse timestamp: ${v}\n`);
        return 1;
      }
      entries = entries.filter((e) => keep(e, t));
    }
    const p = values.get("p");
    if (p !== undefined) {
      const max = /^\d$/.test(p) ? Number(p) : PRIO[p];
      if (max === undefined) {
        ctx.err(`Unknown log level ${p}\n`);
        return 1;
      }
      entries = entries.filter((e) => e.prio <= max);
    }
    const n = values.get("n") ?? (flags.has("f") ? "10" : undefined);
    if (n !== undefined) entries = entries.slice(-Number(n) || entries.length);
    if (flags.has("r")) entries.reverse();
    ctx.out(entries.length ? entries.map((e) => `${journalLine(e)}\n`).join("") : "-- No entries --\n");
    if (flags.has("f")) ctx.note("journalctl -f keeps printing new lines as they're logged until you press Ctrl+C; the practice shell stops here.");
    return 0;
  },
};

export const SYSTEMD: Command[] = [systemctl, journalctl];
