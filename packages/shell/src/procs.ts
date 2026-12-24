/**
 * The machine's processes: an Ubuntu 24.04 cloud VM booted at 06:12 that runs nginx, PostgreSQL 16 and the shop's
 * API, with dev logged in over SSH since 09:55 and a runaway export of dev's eating a CPU since 09:40.
 */

/** How a process answers a signal; see Shell.signal. */
/** How a process meets a signal it doesn't ignore by default: `daemon` reloads on HUP, `session` is the learner's own SSH session. */
export type Reaction = "kernel" | "init" | "shell" | "session" | "daemon" | "export" | "nginx-master" | "nginx-worker" | "exit";

export interface Proc {
  pid: number;
  ppid: number;
  user: string;
  /** The command line ps shows: args, or [name] for a kernel thread. */
  args: string;
  /** The process name the kernel keeps (15 characters at most): what top, pgrep and plain ps show. */
  comm: string;
  tty: string;
  /** R running, S sleeping, I idle kernel thread, T stopped. */
  state: "R" | "S" | "I" | "T";
  /** The rest of ps's STAT: s session leader, l threads, < high priority, + foreground. */
  flags: string;
  start: number;
  /** CPU seconds used at `at`, growing at `share` of one CPU while running. */
  cpu: number;
  at: number;
  share: number;
  vsz: number;
  rss: number;
  shr: number;
  nice: number;
  reaction: Reaction;
  /** The systemd unit the process belongs to. */
  unit?: string;
}

/** 2 CPUs and 1967.8 MiB of memory. */
export const CPUS = 2;
export const MEM_KB = 2015024;
/** The first PID a new process gets. */
export const FIRST_PID = 2041;

/** CPU seconds a process has used by `now`. */
export function cpuTime(p: Proc, now: number): number {
  return p.cpu + (p.state === "T" ? 0 : p.share * Math.max(0, now - p.at));
}

/** The seeded table, keyed by PID; `now` is the machine's clock at the seed (10:00:00), `boot` 06:12:00. */
export function seedProcs(now: number, machine: "server" | "laptop" = "server"): Map<number, Proc> {
  const boot = now - 13680;
  const at = (h: number, m: number, s: number) => now - ((10 - h) * 3600 - m * 60 - s);
  const p = (pid: number, ppid: number, user: string, args: string, comm: string, o: Partial<Proc> = {}): Proc => ({
    pid,
    ppid,
    user,
    args,
    comm,
    tty: "?",
    state: "S",
    flags: "",
    start: boot,
    cpu: 0,
    at: now,
    share: 0,
    vsz: 0,
    rss: 0,
    shr: 0,
    nice: 0,
    reaction: "exit",
    ...o,
  });
  const pg = (pid: number, title: string, cpu: number, rss: number) => p(pid, 640, "postgres", `postgres: 16/main: ${title}`, "postgres", { flags: "s", start: boot + 4, cpu, vsz: 221016, rss, shr: rss - 1536, reaction: "daemon", unit: "postgresql@16-main.service" });
  if (machine === "laptop") {
    // dev's laptop, booted this morning: the desktop's terminal and the bash the learner types into.
    const laptop = [
      p(1, 0, "root", "/sbin/init splash", "systemd", { flags: "s", start: boot, cpu: 3.12, vsz: 23580, rss: 14208, shr: 9856, reaction: "init" }),
      p(2, 0, "root", "[kthreadd]", "kthreadd", { reaction: "kernel" }),
      p(312, 1, "root", "/usr/lib/systemd/systemd-journald", "systemd-journal", { flags: "s", start: boot + 1, cpu: 0.58, vsz: 50456, rss: 16384, shr: 15104, unit: "systemd-journald.service" }),
      p(1980, 1, "dev", "/usr/libexec/gnome-terminal-server", "gnome-terminal-", { flags: "sl", start: at(9, 12, 40), cpu: 4.2, vsz: 612344, rss: 52480, shr: 39168 }),
      p(2214, 1980, "dev", "bash", "bash", { tty: "pts/0", flags: "s", start: at(9, 12, 41), cpu: 0.02, vsz: 8800, rss: 5376, shr: 3584, reaction: "shell" }),
    ];
    return new Map(laptop.map((x) => [x.pid, x]));
  }
  const list = [
    p(1, 0, "root", "/sbin/init", "systemd", { flags: "s", cpu: 2.84, vsz: 22436, rss: 13184, shr: 9344, reaction: "init" }),
    p(2, 0, "root", "[kthreadd]", "kthreadd", { reaction: "kernel" }),
    p(14, 2, "root", "[ksoftirqd/0]", "ksoftirqd/0", { cpu: 0.21, reaction: "kernel" }),
    p(15, 2, "root", "[rcu_preempt]", "rcu_preempt", { state: "I", cpu: 0.44, reaction: "kernel" }),
    p(312, 1, "root", "/usr/lib/systemd/systemd-journald", "systemd-journal", { flags: "s", start: boot + 1, cpu: 0.61, vsz: 50456, rss: 15872, shr: 14848, unit: "systemd-journald.service" }),
    p(548, 1, "root", "/usr/sbin/cron -f -P", "cron", { flags: "s", start: boot + 3, cpu: 0.07, vsz: 6696, rss: 2688, shr: 2432, reaction: "daemon", unit: "cron.service" }),
    p(601, 1, "root", "sshd: /usr/sbin/sshd -D [listener] 0 of 10-100 startups", "sshd", { flags: "s", start: boot + 3, cpu: 0.05, vsz: 12020, rss: 7936, shr: 6912, reaction: "daemon", unit: "ssh.service" }),
    p(640, 1, "postgres", "/usr/lib/postgresql/16/bin/postgres -D /var/lib/postgresql/16/main -c config_file=/etc/postgresql/16/main/postgresql.conf", "postgres", { flags: "s", start: boot + 4, cpu: 0.41, vsz: 220880, rss: 30336, shr: 27776, reaction: "daemon", unit: "postgresql@16-main.service" }),
    pg(653, "checkpointer", 0.02, 7424),
    pg(654, "background writer", 0.01, 6144),
    pg(656, "walwriter", 0.01, 10240),
    pg(657, "autovacuum launcher", 0.03, 8960),
    pg(658, "logical replication launcher", 0.0, 7680),
    p(701, 1, "root", "nginx: master process /usr/sbin/nginx -g daemon on; master_process on;", "nginx", { flags: "s", start: boot + 3, cpu: 0.0, vsz: 55196, rss: 1720, shr: 1536, reaction: "nginx-master", unit: "nginx.service" }),
    p(702, 701, "www-data", "nginx: worker process", "nginx", { start: boot + 3, cpu: 0.04, vsz: 55860, rss: 5512, shr: 3840, reaction: "nginx-worker", unit: "nginx.service" }),
    p(703, 701, "www-data", "nginx: worker process", "nginx", { start: boot + 3, cpu: 0.03, vsz: 55860, rss: 5384, shr: 3712, reaction: "nginx-worker", unit: "nginx.service" }),
    p(812, 1, "www-data", "/usr/bin/node /srv/shop-api/server.js", "node", { flags: "sl", start: boot + 4, cpu: 133.551, share: 0.003, vsz: 998432, rss: 61440, shr: 41984, unit: "shop-api.service" }),
    p(1402, 601, "root", "sshd: dev [priv]", "sshd", { flags: "s", start: at(9, 55, 12), cpu: 0.02, vsz: 14464, rss: 9088, shr: 7808 }),
    p(1466, 1402, "dev", "sshd: dev@pts/0", "sshd", { start: at(9, 55, 13), cpu: 0.01, vsz: 14724, rss: 6656, shr: 4864, reaction: "session" }),
    p(1467, 1466, "dev", "-bash", "bash", { tty: "pts/0", flags: "s", start: at(9, 55, 13), cpu: 0.03, vsz: 8800, rss: 5504, shr: 3712, reaction: "shell" }),
    p(1488, 1, "dev", "python3 /opt/reports/export.py", "python3", { state: "R", start: at(9, 40, 2), cpu: 1195, share: 0.997, vsz: 129408, rss: 99840, shr: 6528, reaction: "export" }),
  ];
  return new Map(list.map((x) => [x.pid, x]));
}
