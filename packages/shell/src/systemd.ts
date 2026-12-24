/**
 * systemd for the practice machine: the units that own its services, their states and restart policies, and the
 * journal they write to. Times and wording follow systemd 255 (Ubuntu 24.04).
 */
import { cpuTime, type Proc } from "./procs";
import { LAPTOP_FINGERPRINT } from "./machine";
import { signalName } from "./signals";
import type { Shell } from "./shell";

export interface Entry {
  t: number;
  ident: string;
  pid: number;
  unit?: string;
  msg: string;
  /** syslog priority: 3 err, 4 warning, 5 notice, 6 info. */
  prio: number;
}

export interface Unit {
  name: string;
  description: string;
  path: string;
  docs: string[];
  type: "simple" | "forking" | "notify";
  restart: "no" | "on-failure" | "always";
  restartSec: number;
  exec: string;
  /** "static" units have no [Install] section; the rest are enabled by a link in multi-user.target.wants. */
  install: "static" | "wants" | "runtime";
  active: "active" | "inactive" | "failed" | "activating";
  since: number;
  main?: number;
  /** How the last main process ended, for status after it stopped. */
  last?: { pid: number; signal: string };
  restarts: number;
  tasks: number;
  memory: string;
  peak: string;
  /** What the service prints when it starts, as its main process. */
  hello: string[];
  /** The processes it starts, the first being the main one (copied from the boot-time table). */
  templates: Proc[];
  /** CPU used by processes of earlier runs, counted for "Consumed". */
  stopping?: boolean;
}

export const WANTS = "/etc/systemd/system/multi-user.target.wants";
const CLEAN = new Set(["TERM", "INT", "HUP", "PIPE"]);
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const pad = (n: number) => String(n).padStart(2, "0");

/** `Nov 01 06:12:04`, the journal's short timestamp. */
export function shortTime(t: number): string {
  const d = new Date(t * 1000);
  return `${MON[d.getUTCMonth()]} ${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

/** `Sun 2026-11-01 06:12:04 UTC`, as status prints a timestamp. */
export function longTime(t: number): string {
  const d = new Date(t * 1000);
  return `${DAY[d.getUTCDay()]} ${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
}

/** systemd's format_timestamp_relative, to the second; under a second reads as 1s (the time it takes to type). */
export function ago(seconds: number): string {
  const d = Math.max(1, Math.floor(seconds));
  const [MIN, H, D, W, M, Y] = [60, 3600, 86400, 604800, 2629800, 31557600];
  if (d >= Y) return `${Math.floor(d / Y)} years ${Math.floor((d % Y) / M)} months ago`;
  if (d >= M) return `${Math.floor(d / M)} months ${Math.floor((d % M) / D)} days ago`;
  if (d >= W) return `${Math.floor(d / W)} weeks ${Math.floor((d % W) / D)} days ago`;
  if (d >= 2 * D) return `${Math.floor(d / D)} days ago`;
  if (d >= 25 * H) return `1 day ${Math.floor((d - D) / H)}h ago`;
  if (d >= 6 * H) return `${Math.floor(d / H)}h ago`;
  if (d >= H) return `${Math.floor(d / H)}h ${Math.floor((d % H) / MIN)}min ago`;
  if (d >= 5 * MIN) return `${Math.floor(d / MIN)}min ago`;
  if (d >= MIN) return `${Math.floor(d / MIN)}min ${d % MIN}s ago`;
  return `${d}s ago`;
}

/** systemd's format_timespan to the millisecond: 2min 13.551s, 412ms. */
export function timespan(seconds: number): string {
  const ms = Math.round(seconds * 1000);
  if (ms < 1000) return `${ms}ms`;
  const parts: string[] = [];
  let left = ms;
  for (const [n, unit] of [
    [3600000, "h"],
    [60000, "min"],
  ] as const) {
    if (left >= n) {
      parts.push(`${Math.floor(left / n)}${unit}`);
      left %= n;
    }
  }
  if (left) parts.push(`${(left / 1000).toFixed(3).replace(/\.?0+$/, "")}s`);
  return parts.join(" ");
}

export class Systemd {
  units = new Map<string, Unit>();
  journal: Entry[] = [];

  constructor(private sh: Shell) {
    const boot = sh.now - 13680;
    const of = (unit: string) => [...sh.procs.values()].filter((p) => p.unit === unit).sort((a, b) => a.pid - b.pid);
    const unit = (name: string, o: Partial<Unit> & Pick<Unit, "description" | "path" | "exec">): Unit => {
      const templates = of(name).map((p) => ({ ...p }));
      return { name, docs: [], type: "simple", restart: "no", restartSec: 0.1, install: "wants", active: "active", since: templates[0]?.start ?? boot, main: templates[0]?.pid, restarts: 0, tasks: 1, memory: "1.0M", peak: "1.2M", hello: [], templates, ...o };
    };
    const all = [
      unit("systemd-journald.service", { description: "Journal Service", path: "/usr/lib/systemd/system/systemd-journald.service", docs: ["man:systemd-journald.service(8)", "man:journald.conf(5)"], type: "notify", restart: "always", restartSec: 0, install: "static", exec: "/usr/lib/systemd/systemd-journald", memory: "15.5M", peak: "16.0M" }),
      unit("cron.service", { description: "Regular background program processing daemon", path: "/usr/lib/systemd/system/cron.service", docs: ["man:cron(8)"], restart: "on-failure", exec: "/usr/sbin/cron -f -P $EXTRA_OPTS", memory: "2.6M", peak: "3.4M", hello: ["(CRON) INFO (pidfile fd = 3)", "(CRON) INFO (Running @reboot jobs)"] }),
      unit("nginx.service", { description: "A high performance web server and a reverse proxy server", path: "/usr/lib/systemd/system/nginx.service", docs: ["man:nginx(8)"], type: "forking", exec: "/usr/sbin/nginx -g daemon on; master_process on;", tasks: 3, memory: "6.4M", peak: "7.1M" }),
      unit("ssh.service", { description: "OpenBSD Secure Shell server", path: "/usr/lib/systemd/system/ssh.service", docs: ["man:sshd(8)", "man:sshd_config(5)"], type: "notify", restart: "on-failure", exec: "/usr/sbin/sshd -D $SSHD_OPTS", memory: "7.8M", peak: "8.4M", hello: ["Server listening on 0.0.0.0 port 22.", "Server listening on :: port 22."] }),
      unit("postgresql@16-main.service", { description: "PostgreSQL Cluster 16-main", path: "/usr/lib/systemd/system/postgresql@.service", docs: ["man:pg_ctlcluster(8)"], type: "forking", install: "runtime", exec: "/usr/bin/pg_ctlcluster --skip-systemctl-redirect 16-main start", tasks: 6, memory: "37.4M", peak: "41.0M" }),
      unit("shop-api.service", { description: "Tintelix shop API", path: "/etc/systemd/system/shop-api.service", restart: "on-failure", restartSec: 2, exec: "/usr/bin/node /srv/shop-api/server.js", tasks: 11, memory: "60.0M", peak: "64.2M", hello: ["shop-api listening on 127.0.0.1:3000"] }),
    ];
    // The laptop runs none of the server's services: only the journal.
    for (const u of sh.machine === "laptop" ? all.filter((u) => u.name === "systemd-journald.service") : all) this.units.set(u.name, u);
    if (sh.machine === "laptop") this.journal.push({ t: boot + 1, ident: "systemd", pid: 1, unit: "systemd-journald.service", msg: "Started systemd-journald.service - Journal Service.", prio: 6 });
    else this.seedJournal(boot);
    sh.onExit((p, sig) => this.exited(p, sig));
  }

  /** The boot's journal: the units starting, the hourly cron runs, and dev logging in over SSH. */
  private seedJournal(boot: number) {
    const at = (h: number, m: number, s: number) => boot - (6 * 3600 + 12 * 60) + h * 3600 + m * 60 + s;
    const sd = (t: number, unit: string, msg: string) => this.journal.push({ t, ident: "systemd", pid: 1, unit, msg, prio: 6 });
    const app = (t: number, unit: string, ident: string, pid: number, msg: string) => this.journal.push({ t, ident, pid, unit, msg, prio: 6 });
    sd(at(6, 12, 1), "systemd-journald.service", "Started systemd-journald.service - Journal Service.");
    sd(at(6, 12, 3), "cron.service", "Started cron.service - Regular background program processing daemon.");
    app(at(6, 12, 3), "cron.service", "cron", 548, "(CRON) INFO (pidfile fd = 3)");
    app(at(6, 12, 3), "cron.service", "cron", 548, "(CRON) INFO (Running @reboot jobs)");
    sd(at(6, 12, 3), "nginx.service", "Starting nginx.service - A high performance web server and a reverse proxy server...");
    sd(at(6, 12, 3), "nginx.service", "Started nginx.service - A high performance web server and a reverse proxy server.");
    sd(at(6, 12, 3), "ssh.service", "Starting ssh.service - OpenBSD Secure Shell server...");
    app(at(6, 12, 3), "ssh.service", "sshd", 601, "Server listening on 0.0.0.0 port 22.");
    app(at(6, 12, 3), "ssh.service", "sshd", 601, "Server listening on :: port 22.");
    sd(at(6, 12, 3), "ssh.service", "Started ssh.service - OpenBSD Secure Shell server.");
    sd(at(6, 12, 4), "postgresql@16-main.service", "Starting postgresql@16-main.service - PostgreSQL Cluster 16-main...");
    sd(at(6, 12, 4), "postgresql@16-main.service", "Started postgresql@16-main.service - PostgreSQL Cluster 16-main.");
    sd(at(6, 12, 4), "shop-api.service", "Started shop-api.service - Tintelix shop API.");
    app(at(6, 12, 4), "shop-api.service", "node", 812, "shop-api listening on 127.0.0.1:3000");
    for (const [h, pid] of [
      [7, 1021],
      [8, 1187],
      [9, 1325],
    ] as const)
      this.cronRun(at(h, 17, 0), pid, "root", 0, "cd / && run-parts --report /etc/cron.hourly", false);
    app(at(9, 55, 12), "ssh.service", "sshd", 1402, `Accepted publickey for dev from 203.0.113.50 port 51822 ssh2: ED25519 ${LAPTOP_FINGERPRINT}`);
    app(at(9, 55, 12), "ssh.service", "sshd", 1402, "pam_unix(sshd:session): session opened for user dev(uid=1000) by (uid=0)");
  }

  /** The journal lines of one cron job: the PAM session around its CMD, and the No MTA line if it printed anything. */
  cronRun(t: number, pid: number, user: string, uid: number, cmd: string, printed: boolean): void {
    const add = (p: number, msg: string) => this.journal.push({ t, ident: "CRON", pid: p, unit: "cron.service", msg, prio: 6 });
    add(pid, `pam_unix(cron:session): session opened for user ${user}(uid=${uid}) by (uid=0)`);
    add(pid + 1, `(${user}) CMD (${cmd})`);
    if (printed) add(pid, "(CRON) info (No MTA installed, discarding output)");
    add(pid, `pam_unix(cron:session): session closed for user ${user}`);
  }

  /** Finds a unit by name, with .service added when there's no suffix; sshd is ssh's alias. */
  find(name: string): Unit | undefined {
    const full = name.includes(".") ? name : `${name}.service`;
    return this.units.get(full === "sshd.service" ? "ssh.service" : full);
  }

  enabled(u: Unit): "enabled" | "disabled" | "static" | "enabled-runtime" {
    if (u.install === "static") return "static";
    if (u.install === "runtime") return "enabled-runtime";
    return this.sh.fs.lstat(`${WANTS}/${u.name}`) ? "enabled" : "disabled";
  }

  /** The unit's processes now, main first. */
  procs(u: Unit): Proc[] {
    return [...this.sh.procs.values()].filter((p) => p.unit === u.name).sort((a, b) => (a.pid === u.main ? -1 : b.pid === u.main ? 1 : a.pid - b.pid));
  }

  private log(u: Unit, msg: string, prio = 6) {
    this.journal.push({ t: this.sh.now, ident: "systemd", pid: 1, unit: u.name, msg, prio });
  }

  private consumed(u: Unit, extra: Proc[]) {
    const cpu = [...extra, ...this.procs(u)].reduce((n, p) => n + cpuTime(p, this.sh.now), 0);
    this.log(u, `${u.name}: Consumed ${timespan(cpu)} CPU time.`);
  }

  /** Starts a unit's processes and logs it. */
  start(u: Unit): void {
    if (u.active === "active") return;
    if (u.type !== "simple") this.log(u, `Starting ${u.name} - ${u.description}...`);
    const map = new Map<number, number>();
    let main: Proc | undefined;
    for (const t of u.templates) {
      const p = this.sh.spawn({ ...t, ppid: map.get(t.ppid) ?? t.ppid, state: t.state === "T" ? "S" : t.state });
      map.set(t.pid, p.pid);
      if (t.pid === u.templates[0]!.pid) {
        main = p;
        p.cpu = 0.412;
      }
    }
    u.main = main?.pid;
    u.active = "active";
    u.since = this.sh.now;
    this.log(u, `Started ${u.name} - ${u.description}.`);
    const ident = main?.comm ?? "";
    for (const line of u.hello) this.journal.push({ t: this.sh.now, ident, pid: main?.pid ?? 0, unit: u.name, msg: line, prio: 6 });
  }

  /** Stops a unit: TERM to its processes, then the lines systemd writes. */
  stop(u: Unit): void {
    if (u.active !== "active" && u.active !== "activating") return;
    this.log(u, `Stopping ${u.name} - ${u.description}...`);
    const gone = this.procs(u);
    u.stopping = true;
    for (const p of gone) this.sh.endProcess(p, 15);
    u.stopping = false;
    if (u.main !== undefined) u.last = { pid: u.main, signal: "TERM" };
    u.main = undefined;
    u.active = "inactive";
    u.since = this.sh.now;
    this.log(u, `${u.name}: Deactivated successfully.`);
    this.log(u, `Stopped ${u.name} - ${u.description}.`);
    this.consumed(u, gone);
  }

  /** systemd hears a process end: when it was a unit's main process, the rest of the unit goes, and maybe it restarts. */
  private exited(p: Proc, sig: number): void {
    const u = p.unit ? this.units.get(p.unit) : undefined;
    if (!u || u.stopping || u.main !== p.pid) return;
    const name = signalName(sig) ?? "";
    const rest = this.procs(u);
    u.stopping = true;
    for (const x of rest) this.sh.endProcess(x, 9);
    u.stopping = false;
    u.main = undefined;
    u.last = { pid: p.pid, signal: name };
    u.since = this.sh.now;
    if (sig === 0 || CLEAN.has(name)) {
      u.active = "inactive";
      this.log(u, `${u.name}: Deactivated successfully.`);
      this.consumed(u, [p, ...rest]);
      return;
    }
    this.log(u, `${u.name}: Main process exited, code=killed, status=${sig}/${name}`, 5);
    this.log(u, `${u.name}: Failed with result 'signal'.`, 4);
    this.consumed(u, [p, ...rest]);
    if (u.restart === "no") {
      u.active = "failed";
      return;
    }
    u.active = "activating";
    this.sh.schedule(this.sh.now + u.restartSec, () => {
      if (u.active !== "activating") return;
      u.restarts++;
      this.log(u, `${u.name}: Scheduled restart job, restart counter is at ${u.restarts}.`);
      this.log(u, `Stopped ${u.name} - ${u.description}.`);
      u.active = "inactive";
      this.start(u);
    });
  }
}
