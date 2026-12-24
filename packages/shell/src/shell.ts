import { firstOperand, labelArgs, parseArgs, type Part } from "./args";
import { COMMANDS, type Command, type CommandContext } from "./commands";
import { ERROR_TEXT } from "./commands/basic";
import { byName, FileSystem, type Denial, type Who } from "./fs";
import { fnmatch, hasGlob, unescape } from "./glob";
import { SERVER_PUBLIC, seedMachine, type Machine } from "./machine";
import { cpuTime, FIRST_PID, seedProcs, type Proc } from "./procs";
import { defaultAction, signalName } from "./signals";
import { Systemd } from "./systemd";
import { runScript } from "./script";
import { startCron } from "./cron";
import { REPO } from "./apt";
import { AbortLine, ExitSignal, Interp, LoopSignal, ReturnSignal, Runaway, STEP_LIMIT, TERM_IO, type IO } from "./interp";
import { parseLine, parseScript, simples, type Command as AstCommand, type Item, type Redirect, type Simple, type Word } from "./parse";
import { accounts, explainDenial } from "./users";

/** The practice machine's clock: 2026-11-01 10:00:00 UTC, the same instant as the API shop's. */
export const NOW = 1793527200;

export interface Chunk {
  /** match: standard output that grep marks as a match in the terminal; it counts as out everywhere else. */
  stream: "out" | "match" | "err" | "note";
  text: string;
}

/** One command line, run: what the terminal shows, and the state it left. */
export interface RunResult {
  line: string;
  prompt: string;
  chunks: Chunk[];
  /** What reached the terminal as standard output and standard error (not what went into pipes or files). */
  stdout: string;
  stderr: string;
  exit: number;
  cwd: string;
  clear: boolean;
  /** The line didn't finish a command (more: the prompt is now > ), or a program asked a question (answer). */
  waiting?: "more" | "answer";
  /** A pager less opened: the terminal pages through it until q. */
  pager?: { name: string; text: string };
}


const OPERATOR = {
  "|": ["pipe", "the output on the left becomes the input on the right"],
  "&&": ["and", "run the next command only if this one worked"],
  "||": ["or", "run the next command only if this one failed"],
  ";": ["then", "then run the next command"],
} as const;
const REDIRECT: Record<Redirect["op"], [string, string]> = {
  ">": ["write the output to this file, replacing what's there", "the file to write"],
  ">>": ["add the output to the end of this file", "the file to add to"],
  "<": ["read the input from this file", "the file to read"],
  "2>": ["write the errors to this file", "the file for the errors"],
  "2>>": ["add the errors to the end of this file", "the file for the errors"],
  "2>&1": ["send the errors where the output goes", ""],
  ">&2": ["send the output where the errors go", ""],
  "&>": ["write the output and the errors to this file", "the file to write"],
  "&>>": ["add the output and the errors to the end of this file", "the file to add to"],
  "<<": ["read the input from the lines below, up to the end marker", "the line that ends the input"],
  "<<-": ["read the input from the lines below, tabs removed, up to the end marker", "the line that ends the input"],
  "<<<": ["read this text as the input", "the text to read"],
};
const KEYWORD: Record<Exclude<AstCommand["kind"], "simple">, [string, string]> = {
  if: ["if", "runs the commands after then when the test after if succeeds"],
  for: ["for", "runs the commands between do and done once for each word"],
  cfor: ["for (( ))", "sets up a counter, then runs the commands between do and done while its test is true, stepping it each time"],
  while: ["while", "runs the commands between do and done while the test succeeds"],
  until: ["until", "runs the commands between do and done until the test succeeds"],
  group: ["{ }", "runs the commands inside as one, in this shell"],
  subshell: ["( )", "runs the commands inside in a copy of this shell"],
  function: ["function", "names the commands inside so you can run them by that name"],
  arith: ["(( ))", "works out arithmetic: true when the answer isn't 0"],
  test: ["[[ ]]", "tests files, strings and numbers: bash's own form of test"],
  unsupported: ["case", "not in this practice shell"],
};

/** What sudo was told about the environment: -E (true) or --preserve-env=A,B, and VAR=value words. */
export interface SudoOptions {
  preserve?: true | string[];
  assign?: [string, string][];
}

const basename = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const EDITORS = new Set(["nano", "vim", "vi", "emacs", "pico", "ed", "micro", "joe"]);
/** The PATH /etc/environment gives a login on Ubuntu 24.04, before ~/.profile adds to it. */
const LOGIN_PATH = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/usr/games:/usr/local/games:/snap/bin";
/** sudo's PATH on Ubuntu (secure_path in /etc/sudoers). */
const SECURE_PATH = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/snap/bin";

export class Shell {
  host: string;
  env!: Map<string, string>;
  /** $?: the last command's exit status. */
  status = 0;
  now = NOW;
  /** The processes running, by PID. */
  procs!: Map<number, Proc>;
  /** The PID the next process gets. */
  nextPid = FIRST_PID;
  /** systemd: the units, their states and the journal. */
  systemd!: Systemd;
  /** Things that happen at a time: a service restarting after RestartSec, a job finishing. */
  private events: { at: number; fire: () => void }[] = [];
  /** Called for each whole minute the clock passes: cron. */
  private minuteHooks: ((minute: number) => void)[] = [];
  /** The last whole minute the hooks have seen. */
  private minuteDone = Math.floor(NOW / 60) * 60;
  /** Set by clear; read once by the line that ran it. */
  clearRequested = false;
  /** Set by less in a terminal; read once by the line that ran it. */
  pagerRequested: { name: string; text: string } | null = null;
  /** Shells opened inside this one by sudo -i, sudo -s or su: who, where and with what to return to on exit. */
  sessions: { user: string; cwd: string; env: Map<string, string>; exported: Set<string>; login: boolean }[] = [];
  /** The users outside the commands sudo is running right now, outermost first. */
  private callers: string[] = [];
  /** Whether this shell has said why sudo didn't ask for a password. */
  sudoNoted = false;

  constructor(
    readonly fs: FileSystem,
    public user: string,
    public cwd: string,
    readonly machine: Machine = "server",
  ) {
    this.host = (fs.lstat("/etc/hostname")?.content ?? "localhost").trim();
    this.procs = seedProcs(NOW, machine);
    this.loginUser = user;
    this.seedLogin();
  }

  /** The user a login on this machine starts as. */
  private readonly loginUser: string;
  /** The PID of the learner's own bash ($$), and of the process that started it ($PPID). */
  get shellPid(): number {
    return this.machine === "laptop" ? 2214 : 1467;
  }

  /**
   * The variables a fresh login starts with, before ~/.profile runs. On the server, what sshd and PAM give a login on a
   * 24.04 cloud server; on the laptop, what a desktop terminal gives.
   */
  private seedLogin(): void {
    const user = this.user;
    const uid = this.who().uid;
    const ssh = this.machine === "server";
    const vars: [string, string][] = [
      ["SHELL", "/bin/bash"],
      ["PWD", this.cwd],
      ["LOGNAME", user],
      ["XDG_SESSION_TYPE", ssh ? "tty" : "wayland"],
      ...(ssh ? ([["MOTD_SHOWN", "pam"]] as [string, string][]) : []),
      ["HOME", this.home()],
      ["LANG", "C.UTF-8"],
      ...(ssh ? ([["SSH_CONNECTION", "203.0.113.50 51822 10.0.1.25 22"]] as [string, string][]) : []),
      ["LESSCLOSE", "/usr/bin/lesspipe %s %s"],
      ["XDG_SESSION_CLASS", "user"],
      ["TERM", "xterm-256color"],
      ["LESSOPEN", "| /usr/bin/lesspipe %s"],
      ["USER", user],
      ["SHLVL", "1"],
      ["XDG_SESSION_ID", ssh ? "3" : "2"],
      ["XDG_RUNTIME_DIR", `/run/user/${uid}`],
      ...(ssh ? ([["SSH_CLIENT", "203.0.113.50 51822 22"]] as [string, string][]) : []),
      ["XDG_DATA_DIRS", "/usr/local/share:/usr/share:/var/lib/snapd/desktop"],
      ["PATH", LOGIN_PATH],
      ["DBUS_SESSION_BUS_ADDRESS", `unix:path=/run/user/${uid}/bus`],
      ...(ssh ? ([["SSH_TTY", "/dev/pts/0"]] as [string, string][]) : []),
    ];
    this.env = new Map(vars);
    this.exported = new Set([...this.env.keys(), "OLDPWD"]);
    // Variables bash sets for itself, which programs don't see unless exported.
    for (const [k, v] of [
      ["HOSTNAME", this.host],
      ["BASH", "/usr/bin/bash"],
      ["BASH_VERSION", "5.2.21(1)-release"],
      ["HOSTTYPE", "x86_64"],
      ["OSTYPE", "linux-gnu"],
      ["MACHTYPE", "x86_64-pc-linux-gnu"],
      ["IFS", " \t\n"],
      ["PS1", "\\u@\\h:\\w\\$ "],
      ["PS2", "> "],
      ["PS4", "+ "],
      ["PPID", ssh ? "1466" : "1980"],
    ] as const)
      this.env.set(k, v);
  }

  /** Runs ~/.profile as a login does, quietly: PATH gains ~/bin and ~/.bashrc's aliases are set. */
  sourceProfile(): void {
    const profile = `${this.home()}/.profile`;
    const read = this.fs.read(profile, this.who());
    if (!read.ok) return;
    const quiet: CommandContext = { shell: this, stdin: null, out: () => {}, err: () => {}, note: () => {}, tty: false, mark: () => {}, page: () => {} };
    this.sourceText(read.content, profile, [], quiet);
    this.status = 0;
  }

  /** A fresh login on this machine as `user` (dev unless said), as ssh gives: new variables, home folder and options; the files stay as they are. */
  login(user: string = this.loginUser): void {
    this.sessions = [];
    this.callers = [];
    // A connection is a new line of work: its commands get the whole 10,000-command budget again.
    this.interp.steps = 0;
    this.user = user;
    this.cwd = this.home();
    this.seedLogin();
    this.env.set("PWD", this.cwd);
    this.readonly = new Set();
    this.positional = [];
    this.functions = new Map();
    this.aliases = new Map();
    this.hash = new Map();
    this.options = { errexit: false, xtrace: false, nounset: false, pipefail: false };
    this.locals = [];
    this.pending = null;
    this.awaiting = null;
    this.status = 0;
    this.sourceProfile();
  }

  /** Moves this machine's clock up to another's, so two machines agree on the time (their events run as it passes). */
  syncClock(other: Shell): void {
    if (other.now > this.now) this.advance(other.now - this.now);
  }

  /** The machines this one has reached, kept so their files stay between connections. */
  private network: { server?: Shell } = {};
  /** The ssh session this terminal has open on another machine; lines typed go there until it closes. */
  remote: { shell: Shell; host: string } | null = null;
  /** Set on a machine while another one's ssh session is logged in to it: exit at its prompt closes the session. */
  sshSession = false;

  /** Set when exit or logout ends the ssh session this machine is serving: the status the session ends with. */
  closed: number | null = null;

  /** A line typed while an ssh session is open: the server runs it; when it logs out, the session closes here. */
  private runRemote(raw: string): RunResult {
    const remote = this.remote!;
    remote.shell.syncClock(this);
    const r = remote.shell.run(raw);
    this.syncClock(remote.shell);
    if (remote.shell.closed === null) return r;
    const status = remote.shell.closed;
    remote.shell.closed = null;
    remote.shell.sshSession = false;
    this.remote = null;
    this.status = status;
    const closing = `Connection to ${remote.host} closed.\n`;
    const chunks = [...r.chunks];
    const last = chunks.at(-1);
    if (last?.stream === "err") chunks[chunks.length - 1] = { ...last, text: last.text + closing };
    else chunks.push({ stream: "err", text: closing });
    return { ...r, chunks, stderr: r.stderr + closing, exit: status, cwd: this.cwd };
  }

  /** The machine the learner is typing into: this one, or the one an ssh session is open on. */
  active(): Shell {
    return this.remote ? this.remote.shell.active() : this;
  }

  /** The address a name has here: /etc/hosts first, then the names the internet's DNS knows, or a dotted quad. */
  resolveHost(name: string): string | null {
    const n = name.toLowerCase().replace(/^\[|\]$/g, "");
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(n)) return n;
    const hosts = this.fs.lstat("/etc/hosts")?.content ?? "";
    for (const line of hosts.split("\n")) {
      const [addr, ...names] = line.replace(/#.*/, "").trim().split(/\s+/);
      if (addr && names.some((h) => h.toLowerCase() === n)) return addr;
    }
    const dns: Record<string, string> = { "api.tintelix.app": SERVER_PUBLIC, "tintelix.app": SERVER_PUBLIC, "one.one.one.one": "1.1.1.1" };
    return dns[n] ?? null;
  }

  /** The addresses this machine answers on. */
  ownAddresses(): string[] {
    return this.machine === "server" ? ["127.0.0.1", "127.0.1.1", "10.0.1.25", SERVER_PUBLIC] : ["127.0.0.1", "127.0.1.1", "192.168.1.23"];
  }

  /** The machine a name reaches from here and the address it resolved to; null for a name or address nothing answers on. */
  reach(name: string): { shell: Shell; address: string } | null {
    const address = this.resolveHost(name);
    if (!address) return null;
    if (this.ownAddresses().includes(address) || address.startsWith("127.")) return { shell: this, address };
    if (address === SERVER_PUBLIC) return { shell: (this.network.server ??= createShell()), address };
    return null;
  }

  who(): Who {
    return accounts(this.fs).who(this.user) ?? { uid: 65534, gids: [65534] };
  }

  home(): string {
    return accounts(this.fs).home(this.user) ?? "/";
  }

  /** New files get 0o664 for users, 0o644 for root, as Ubuntu's login.defs sets the umask. */
  umask(): number {
    return this.forcedUmask ?? (this.who().uid === 0 ? 0o022 : 0o002);
  }

  /** A umask a daemon gives its children whoever they run as: cron's is 022. */
  forcedUmask: number | null = null;

  /** The working folder with every link followed: where the kernel starts a relative path. */
  physicalCwd(): string {
    const found = this.fs.lookup(this.cwd, this.who());
    return found.ok ? found.real : this.cwd;
  }

  /** A path as the kernel sees it: relative ones joined to the real working folder, dots and slashes left for the walk. */
  resolve(path: string): string {
    if (path.startsWith("/")) return path;
    const cwd = this.physicalCwd();
    return `${cwd === "/" ? "" : cwd}/${path}`;
  }

  explain(denial: Denial): string {
    return explainDenial(denial, this.who(), accounts(this.fs));
  }

  /** bash's prompt, \u@\h:\w\$ : the working folder with ~ for home, and # for root. */
  prompt(): string {
    if (this.remote) return this.remote.shell.prompt();
    if (this.awaiting) return this.awaiting.prompt;
    if (this.pending !== null) return this.env.get("PS2") ?? "> ";
    const home = this.home();
    const where = this.cwd === home ? "~" : this.cwd.startsWith(`${home}/`) ? `~${this.cwd.slice(home.length)}` : this.cwd;
    return `${this.user}@${this.host}:${where}${this.who().uid === 0 ? "#" : "$"} `;
  }

  command(name: string): Command | undefined {
    return COMMANDS.get(name);
  }

  /** The commands this machine has now: builtins, and programs in the system's folders (jq once it's installed). */
  commandNames(): string[] {
    return [...COMMANDS.keys()].filter((n) => /^[a-z]/.test(n) && (COMMANDS.get(n)!.builtin || this.findPrograms(n, LOGIN_PATH).length > 0)).sort();
  }

  /** Every executable file called `name` in the folders of PATH (or of `path`), in order. */
  findPrograms(name: string, path = this.env.get("PATH") ?? ""): string[] {
    if (name.includes("/")) return [];
    const who = this.who();
    const out: string[] = [];
    for (const dir of path.split(":")) {
      if (!dir) continue;
      const path = `${dir.replace(/\/$/, "")}/${name}`;
      const found = this.fs.lookup(path, who);
      if (found.ok && found.node.kind === "file" && this.fs.can(found.node, who, "exec") && !out.includes(path)) out.push(path);
    }
    return out;
  }

  /**
   * The environment sudo gives what it runs. env_reset by default: LANG, TERM and TZ kept, PATH from secure_path,
   * the target's HOME, USER, LOGNAME, MAIL and SHELL. -E keeps every exported variable (and HOME) but PATH;
   * --preserve-env=A,B keeps those; VAR=value words on sudo's line are set last.
   */
  sudoEnvironment(user: string, command: string[], outer: { env: Map<string, string>; exported: Set<string> }, opts: SudoOptions = {}): Map<string, string> {
    const caller = this.callers.at(-1) ?? this.user;
    const callerWho = accounts(this.fs).who(caller) ?? { uid: 65534, gids: [65534] };
    const target = accounts(this.fs).user(user);
    const exported = (k: string) => (outer.exported.has(k) ? outer.env.get(k) : undefined);
    const fresh = new Map<string, string>();
    if (opts.preserve === true) {
      for (const k of outer.exported) if (outer.env.has(k) && !k.startsWith("BASH_FUNC_") && !k.startsWith("LD_")) fresh.set(k, outer.env.get(k)!);
    } else {
      for (const k of ["LANG", "TERM"]) if (exported(k) !== undefined) fresh.set(k, exported(k)!);
      fresh.set("HOME", target?.home ?? "/");
      fresh.set("SHELL", (target?.line ?? "").split(":")[6] || "/bin/bash");
    }
    fresh.set("PATH", SECURE_PATH);
    fresh.set("MAIL", `/var/mail/${user}`);
    fresh.set("LOGNAME", user);
    fresh.set("USER", user);
    if (exported("TZ") !== undefined) fresh.set("TZ", exported("TZ")!);
    if (Array.isArray(opts.preserve)) for (const k of opts.preserve) if (exported(k) !== undefined) fresh.set(k, exported(k)!);
    fresh.set("SUDO_COMMAND", command.join(" "));
    fresh.set("SUDO_USER", caller);
    fresh.set("SUDO_UID", String(callerWho.uid));
    fresh.set("SUDO_GID", String(callerWho.gids[0] ?? callerWho.uid));
    for (const [k, v] of opts.assign ?? []) fresh.set(k, v);
    return fresh;
  }

  /** Runs a command's words as another user, as sudo does: programs from secure_path only, never a builtin. */
  runAs(user: string, argv: string[], ctx: CommandContext, opts: SudoOptions = {}): number {
    const before = this.user;
    const depth = this.sessions.length;
    this.callers.push(before);
    this.user = user;
    const outer = { env: this.env, exported: this.exported };
    this.sudoOuter = outer;
    try {
      const name = argv[0]!;
      const who = this.who();
      let path: string | undefined;
      if (name.includes("/")) {
        const found = this.fs.lookup(this.resolve(name), who);
        if (found.ok && found.node.kind === "file" && this.fs.can(found.node, who, "exec")) path = found.real;
      } else path = this.findPrograms(name, SECURE_PATH)[0];
      if (!path) {
        ctx.err(`sudo: ${name}: command not found\n`);
        // sudo 1.9 adds advice for cd alone, the builtin people try most.
        if (name === "cd") ctx.err('sudo: "cd" is a shell built-in command, it cannot be run directly.\nsudo: the -s option may be used to run a privileged shell.\nsudo: the -D option may be used to run a command in a specific directory.\n');
        return 1;
      }
      // echo and pwd are bash builtins and programs in /usr/bin too: sudo finds and runs the programs.
      const found = COMMANDS.get(basename(path));
      const cmd = found?.program ?? found;
      if (!cmd) {
        ctx.err(`sudo: ${name}: this practice shell can't run it\n`);
        return 1;
      }
      // env_reset: the command gets sudo's short environment, not the caller's exported variables.
      const fresh = this.sudoEnvironment(user, [path, ...argv.slice(1)], outer, opts);
      this.env = fresh;
      this.exported = new Set(fresh.keys());
      return this.invoke(cmd, argv.slice(1), ctx);
    } finally {
      this.sudoOuter = null;
      if (this.sessions.length === depth) {
        this.env = outer.env;
        this.exported = outer.exported;
      }
      this.callers.pop();
      // A su or sudo -i run this way opened a shell as its user: that user stays until exit.
      if (this.sessions.length === depth) this.user = before;
    }
  }

  /** Runs a program found in PATH, as find -exec does: no builtins. Null when there's no such program. */
  runProgram(argv: string[], ctx: CommandContext): number | null {
    const name = argv[0]!;
    const who = this.who();
    let path: string | undefined;
    if (name.includes("/")) {
      const found = this.fs.lookup(this.resolve(name), who);
      if (found.ok && found.node.kind === "file" && this.fs.can(found.node, who, "exec")) path = found.real;
    } else path = this.findPrograms(name)[0];
    const found = path ? COMMANDS.get(basename(path)) : undefined;
    const cmd = found?.program ?? found;
    if (cmd) return this.invoke(cmd, argv.slice(1), ctx);
    const script = path ? this.scriptShell(path) : null;
    return script ? runScript(this, name, path!, argv.slice(1), ctx, script === "sh") : null;
  }

  /** Opens a shell as another user (sudo -i, sudo -s, su); a login shell starts in their home. */
  enterShell(user: string, login: boolean): void {
    const outer = this.sudoOuter ?? { env: this.env, exported: this.exported };
    this.sessions.push({ user: this.callers[0] ?? this.user, cwd: this.cwd, env: new Map(outer.env), exported: new Set(outer.exported), login });
    this.user = user;
    this.env.set("HOME", this.home());
    this.env.set("USER", user);
    this.env.set("LOGNAME", user);
    if (login) {
      this.cwd = this.home();
      this.env.set("PWD", this.cwd);
    }
  }

  /** sudo -i and sudo -s: a new bash as the user, with sudo's environment and what bash sets for itself. */
  enterSudoShell(user: string, login: boolean, opts: SudoOptions = {}): void {
    const outer = { env: this.env, exported: this.exported };
    this.callers.push(this.user);
    let env: Map<string, string>;
    try {
      env = this.sudoEnvironment(user, ["/bin/bash"], outer, opts);
    } finally {
      this.callers.pop();
    }
    const own = ["HOSTNAME", "BASH", "BASH_VERSION", "HOSTTYPE", "OSTYPE", "MACHTYPE", "PS1", "PS2", "PS4", "PPID"].map((k) => [k, outer.env.get(k)] as const);
    this.enterShell(user, login);
    env.set("SHLVL", "1");
    env.set("PWD", this.cwd);
    const exported = new Set(env.keys());
    for (const [k, v] of own) if (v !== undefined && !exported.has(k)) env.set(k, v);
    env.set("IFS", " \t\n");
    this.env = env;
    this.exported = exported;
  }

  /** Leaves the shell exit was typed in, back to the one that opened it; null in the first shell. */
  leaveShell(): { login: boolean } | null {
    const s = this.sessions.pop();
    if (!s) return null;
    this.user = s.user;
    this.cwd = s.cwd;
    this.env = s.env;
    this.exported = s.exported;
    this.env.set("PWD", s.cwd);
    return { login: s.login };
  }

  /** Called when a process ends, with the signal that ended it (0 for a clean exit): systemd. */
  private exitHooks: ((p: Proc, sig: number) => void)[] = [];
  /** The signal each ended process went with (0 for a normal exit), by PID. */
  readonly endedBy = new Map<number, number>();

  onExit(hook: (p: Proc, sig: number) => void): void {
    this.exitHooks.push(hook);
  }

  /** Takes a PID for a new process. */
  newPid(): number {
    return this.nextPid++;
  }

  /** Ends a process: it leaves the table, its children go to PID 1, and systemd hears of it. */
  endProcess(p: Proc, sig: number): void {
    if (!this.procs.delete(p.pid)) return;
    this.endedBy.set(p.pid, sig);
    for (const child of this.procs.values()) if (child.ppid === p.pid) child.ppid = 1;
    for (const hook of this.exitHooks) hook(p, sig);
  }

  /** Starts a process like `like` (a copy with a new PID, starting now, with no CPU time yet). */
  spawn(like: Omit<Proc, "pid" | "start" | "cpu" | "at">): Proc {
    const p: Proc = { ...like, pid: this.newPid(), start: this.now, cpu: 0, at: this.now };
    this.procs.set(p.pid, p);
    return p;
  }

  /**
   * Sends a signal as the kernel would: the sender must own the process or be root (uid 0); signal 0 only checks.
   * The process then reacts by its kind: see procs.ts and the plan's Global Constraints.
   */
  signal(pid: number, sig: number, uid: number): "ok" | "ESRCH" | "EPERM" {
    const p = this.procs.get(pid);
    if (!p) return "ESRCH";
    if (uid !== 0 && accounts(this.fs).uid(p.user) !== uid) return "EPERM";
    if (sig === 0 || p.reaction === "kernel" || p.reaction === "init") return "ok";
    const name = signalName(sig);
    const action = defaultAction(sig);
    const freeze = () => {
      p.cpu = cpuTime(p, this.now);
      p.at = this.now;
    };
    if (p.reaction === "session" && action !== "ignore" && action !== "cont") {
      this.lastNote =
        action === "stop"
          ? "That's your own SSH session (sshd: dev@pts/0): on a real server your terminal would freeze until it got CONT, and the practice shell keeps it running."
          : "That's your own SSH session (sshd: dev@pts/0): on a real server your connection would close here, and the practice shell keeps it open.";
      return "ok";
    }
    if (action === "stop" && p.reaction !== "shell") {
      freeze();
      p.state = "T";
      return "ok";
    }
    if (action === "cont") {
      if (p.state === "T") {
        p.at = this.now;
        p.state = p.share > 0.5 ? "R" : "S";
      }
      return "ok";
    }
    if (action === "ignore") return "ok";
    switch (p.reaction) {
      case "shell":
        // An interactive bash ignores TERM and INT; anything stronger would close the learner's own session.
        if (name !== "TERM" && name !== "INT" && name !== "QUIT") this.lastNote = "That's the shell you're typing in: on a real server your connection would close here, and the practice shell keeps it open.";
        return "ok";
      case "daemon":
        // sshd, PostgreSQL and cron reread their settings on HUP and carry on.
        if (name === "HUP") return "ok";
        this.endProcess(p, sig);
        return "ok";
      case "export":
        if (name === "TERM" || name === "INT" || name === "HUP") {
          const who = accounts(this.fs).who(p.user);
          if (who) this.fs.remove("/tmp/export.lock", who, this.now, { dir: false });
        }
        this.endProcess(p, sig);
        return "ok";
      case "nginx-master":
        if (name === "HUP") {
          for (const w of [...this.procs.values()].filter((x) => x.ppid === p.pid)) {
            this.procs.delete(w.pid);
            this.spawn(w);
          }
          return "ok";
        }
        if (name === "USR1" || name === "USR2" || name === "WINCH") return "ok";
        for (const w of [...this.procs.values()].filter((x) => x.ppid === p.pid)) this.endProcess(w, sig);
        // QUIT is nginx's graceful shutdown: the workers finish, and the master exits with status 0.
        this.endProcess(p, name === "QUIT" ? 0 : sig);
        return "ok";
      case "nginx-worker": {
        // A worker ignores HUP and USR2 (the master acts on those) and reopens its logs on USR1.
        if (name === "HUP" || name === "USR2" || name === "USR1") return "ok";
        this.endProcess(p, sig);
        // The master starts a new worker in place of one that died.
        if (this.procs.has(p.ppid)) this.spawn(p);
        return "ok";
      }
      default:
        this.endProcess(p, sig);
        return "ok";
    }
  }

  /** A note a signal left for the command that sent it (the learner's own shell). */
  lastNote: string | null = null;

  /** Arranges for something to happen when the clock reaches `at`. */
  schedule(at: number, fire: () => void): void {
    this.events.push({ at, fire });
  }

  /** Calls `hook` with each whole minute (epoch seconds) the clock moves past. */
  onMinute(hook: (minute: number) => void): void {
    this.minuteHooks.push(hook);
  }

  private advancing = false;

  /**
   * Moves the clock forward, firing events and minute hooks in time order as it passes them. A sleep inside
   * something the clock fired (a cron job's `sleep 120`) runs in the background on a real machine, so it leaves
   * the clock alone here: moving it from inside the loop would start the loop again from within itself.
   */
  advance(seconds: number): void {
    if (this.advancing) return;
    this.advancing = true;
    try {
      this.advanceFrom(seconds);
    } finally {
      this.advancing = false;
    }
  }

  private advanceFrom(seconds: number): void {
    const end = this.now + seconds;
    for (;;) {
      const event = this.events.reduce<{ at: number; fire: () => void } | null>((a, e) => (!a || e.at < a.at ? e : a), null);
      const minute = this.minuteHooks.length ? this.minuteDone + 60 : Infinity;
      const next = Math.min(event?.at ?? Infinity, minute);
      if (next > end) break;
      this.now = Math.max(this.now, next);
      if (event && event.at === next) {
        this.events.splice(this.events.indexOf(event), 1);
        event.fire();
      } else {
        this.minuteDone = next;
        for (const hook of this.minuteHooks) hook(next);
      }
    }
    this.now = end;
    if (!this.minuteHooks.length) this.minuteDone = Math.floor(end / 60) * 60;
  }

  /** Runs a pasted block line by line, dropping Windows' \r. */
  runAll(text: string): RunResult[] {
    return text.split("\n").map((l) => this.run(l));
  }

  /** What falls due within a few seconds happens while the learner types: the clock then stands a second later. */
  settle(): void {
    const soon = this.events.filter((e) => e.at <= this.now + 5);
    if (!soon.length) return;
    this.advance(Math.max(0, Math.max(...soon.map((e) => e.at)) - this.now));
    this.advance(1);
  }

  run(raw: string): RunResult {
    if (this.remote) return this.runRemote(raw);
    this.settle();
    const line = raw.replace(/\r/g, "");
    let shown = line;
    const prompt = this.prompt();
    const chunks: Chunk[] = [];
    const say = this.say;
    this.say = (stream: Chunk["stream"], text: string) => {
      if (!text) return;
      const last = chunks.at(-1);
      if (last?.stream === stream && stream !== "note") last.text += text;
      else chunks.push({ stream, text });
    };
    this.interp.steps = 0;
    try {
      if (this.awaiting) {
        // The line answers the program that asked (apt's [Y/n]), not the shell. It may ask again (ssh-keygen's
        // passphrase twice), so the answer counts as a whole line; a secret answer isn't shown in the transcript.
        const asked = this.awaiting;
        this.awaiting = null;
        if (asked.secret) shown = "";
        this.wholeLine = true;
        this.status = asked.answer(line);
      } else {
        const text = this.pending === null ? line : `${this.pending}\n${line}`;
        const parsed = parseScript(text);
        if (!parsed.ok && parsed.incomplete) this.pending = text;
        else {
          this.pending = null;
          if (!parsed.ok) {
            this.say("err", `bash: ${parsed.message}\n`);
            this.status = 2;
          } else {
            // A program that asks a question (apt) can wait for the answer only when it's the whole line.
            const [only] = parsed.items;
            this.wholeLine = parsed.items.length === 1 && only!.pipeline.length === 1 && only!.pipeline[0]!.kind === "simple";
            this.runItems(parsed.items, TERM_IO());
          }
        }
      }
    } catch (e) {
      if (e instanceof Runaway) {
        this.say("note", `This was still running after ${STEP_LIMIT.toLocaleString("en-US")} commands, so the practice terminal stopped it, as Ctrl+C would. On a real server it would keep going until you pressed Ctrl+C.\n`);
        this.status = 130;
      } else if (e instanceof RangeError) {
        // A string or list past what JavaScript can hold (printf '%999999999d'): say so rather than crash the page.
        this.say("note", "The practice terminal couldn't finish this: it grew too large to hold.\n");
        this.status = 1;
      } else throw e;
    } finally {
      this.wholeLine = false;
      this.say = say;
    }
    const clear = this.clearRequested;
    const pager = this.pagerRequested;
    this.clearRequested = false;
    this.pagerRequested = null;
    const waiting = this.waiting();
    const text = (...s: Chunk["stream"][]) => chunks.filter((c) => s.includes(c.stream)).map((c) => c.text).join("");
    return { line: shown, prompt, chunks, stdout: text("out", "match"), stderr: text("err"), exit: this.status, cwd: this.cwd, clear, ...(pager ? { pager } : {}), ...(waiting ? { waiting } : {}) };
  }

  /** What was typed so far of a command that needs more lines (an open quote, an if without fi, a heredoc). */
  private pending: string | null = null;
  /** A program waiting for the next line typed as its answer (apt's Do you want to continue? [Y/n]). */
  private awaiting: { prompt: string; answer: (line: string) => number; secret?: boolean } | null = null;

  /** Whether the line being run is one simple command: only then can a program wait for an answer to its question. */
  wholeLine = false;

  /** What the next line typed goes to: a program's question ("answer"), the rest of a command ("more"), or the shell. */
  waiting(): "answer" | "more" | undefined {
    if (this.remote) return this.remote.shell.waiting();
    return this.awaiting ? "answer" : this.pending !== null ? "more" : undefined;
  }

  /** Has the next line answer a program instead of going to the shell; the program prints its own question. */
  ask(prompt: string, answer: (line: string) => number, opts: { secret?: boolean } = {}): void {
    this.awaiting = { prompt, answer, ...(opts.secret ? { secret: true } : {}) };
  }

  /** Ctrl+D at an empty prompt: bash logs out, as exit does; an ssh session closes, and the laptop's terminal stays. */
  eof(): RunResult {
    if (this.waiting()) return this.cancelInput();
    return { ...this.run("exit"), line: "" };
  }

  /** Ctrl+C at the prompt: drops what was typed of an unfinished command, or stops the program that asked. */
  cancelInput(): RunResult {
    if (this.remote) return this.remote.shell.cancelInput();
    const prompt = this.prompt();
    const had = this.pending !== null || this.awaiting !== null;
    this.pending = null;
    this.awaiting = null;
    if (had) this.status = 130;
    return { line: "^C", prompt, chunks: [], stdout: "", stderr: "", exit: this.status, cwd: this.cwd, clear: false };
  }

  /** Where the terminal's output goes while a line runs: run() collects it into chunks. */
  say: (stream: Chunk["stream"], text: string) => void = () => {};

  /** Where errors come from: bash at the prompt, a script and its line, or sh (dash) as cron runs jobs. */
  private modes: { kind: "bash" | "script" | "dash" | "c"; name: string; line: number; base: number }[] = [{ kind: "bash", name: "bash", line: 0, base: 1 }];
  /** Whether a command's output reaches a terminal when it isn't piped (false inside a piped script). */
  ttyOut = true;

  /** The name before an error message: `bash`, `./s.sh: line 4`, `bash: line 1` (bash -c) or `/bin/sh: 1` (dash). */
  errName(): string {
    const m = this.modes.at(-1)!;
    if (m.kind === "bash") return "bash";
    return m.kind === "dash" ? `${m.name}: ${m.line}` : `${m.name}: line ${m.line}`;
  }

  /** dash (sh) words some errors differently from bash: "not found", "cannot create". */
  dash(): boolean {
    return this.modes.at(-1)!.kind === "dash";
  }

  /** Typed at the prompt, not run from a script, bash -c, cron or a subshell: aliases expand only here. */
  interactive(): boolean {
    return this.modes.length === 1 && this.subshells === 0;
  }

  /** $0: the script as it was started, sh for cron's jobs, -bash at the prompt (a login shell). */
  scriptName(): string {
    const m = this.modes.at(-1)!;
    return m.kind === "bash" ? "-bash" : m.name;
  }

  /** In a script, the line the running command starts on (counted from the script's first line). */
  setLine(line: number): void {
    const m = this.modes.at(-1)!;
    if (m.kind !== "bash") m.line = m.base + line - 1;
  }

  /** The line of the script that the command about to run was read from. */
  setBase(line: number): void {
    const m = this.modes.at(-1)!;
    m.base = line;
    m.line = line;
  }

  // ---- variables and the state a subshell copies -------------------------------------------------------------------

  /** Variables a program started from this shell sees: those marked with export. */
  exported = new Set<string>();
  readonly = new Set<string>();
  /** $1, $2 …: a script's or function's arguments. */
  positional: string[] = [];
  functions = new Map<string, Extract<AstCommand, { kind: "function" }>>();
  aliases = new Map<string, string>();
  /** Where bash found each program it ran, and how often (the hash builtin); reset when PATH changes. */
  hash = new Map<string, { path: string; hits: number }>();
  options = { errexit: false, xtrace: false, nounset: false, pipefail: false };
  /** For each function running, the variables it made local and what they were before. */
  locals: Map<string, { value: string | undefined; exported: boolean }>[] = [];
  loopDepth = 0;
  funcDepth = 0;
  /** Inside an if/while test or the left of && ||: set -e leaves failures there alone. */
  condDepth = 0;
  subshells = 0;
  /** Inside a file run with source (or .): return leaves it. */
  sourcing = 0;
  /** The status of the last $( ) in a command with no words: x=$(false) leaves $? at 1. */
  lastSubStatus: number | null = null;
  readonly interp: Interp = new Interp(this);

  setVar(name: string, value: string): void {
    this.env.set(name, value);
    if (name === "PATH") this.hash.clear();
  }

  snapshot() {
    return {
      cwd: this.cwd,
      env: new Map(this.env),
      exported: new Set(this.exported),
      readonly: new Set(this.readonly),
      positional: [...this.positional],
      functions: new Map(this.functions),
      aliases: new Map(this.aliases),
      hash: new Map(this.hash),
      options: { ...this.options },
      locals: this.locals.map((m) => new Map(m)),
      tty: this.ttyOut,
    };
  }

  restore(s: ReturnType<Shell["snapshot"]>): void {
    this.cwd = s.cwd;
    this.env = s.env;
    this.exported = s.exported;
    this.readonly = s.readonly;
    this.positional = s.positional;
    this.functions = s.functions;
    this.aliases = s.aliases;
    this.hash = s.hash;
    this.options = s.options;
    this.locals = s.locals;
    this.ttyOut = s.tty;
  }

  /**
   * Runs `body` as a new bash (a script, bash -c) or sh (cron, #!/bin/sh) would: only exported variables and the
   * ones a new shell sets itself, SHLVL one up, its own arguments, no functions or aliases, and everything undone after.
   */
  child<T>(mode: { kind: "script" | "dash" | "c"; name: string; base?: number }, args: string[], tty: boolean, body: () => T): T {
    const saved = this.snapshot();
    const keep = new Set(["HOSTNAME", "BASH", "BASH_VERSION", "HOSTTYPE", "OSTYPE", "MACHTYPE", "IFS", "PS4", "PPID"]);
    for (const k of [...this.env.keys()]) if (!this.exported.has(k) && !keep.has(k)) this.env.delete(k);
    if (this.exported.has("SHLVL")) this.env.set("SHLVL", String(Number(this.env.get("SHLVL") ?? "0") + 1));
    this.functions = new Map();
    this.aliases = new Map();
    this.options = { errexit: false, xtrace: false, nounset: false, pipefail: false };
    this.positional = args;
    this.locals = [];
    this.ttyOut = tty;
    const depths = [this.loopDepth, this.funcDepth, this.condDepth, this.subshells] as const;
    this.loopDepth = this.funcDepth = this.condDepth = this.subshells = 0;
    this.modes.push({ kind: mode.kind, name: mode.name, line: mode.base ?? 1, base: mode.base ?? 1 });
    try {
      return body();
    } finally {
      this.modes.pop();
      [this.loopDepth, this.funcDepth, this.condDepth, this.subshells] = depths;
      this.restore(saved);
    }
  }

  /** Runs `body` as cron's sh would, with the variables the job is given (set inside body). */
  inChild<T>(mode: { kind: "script" | "dash"; name: string; line: number }, tty: boolean, body: (setLine: (n: number) => void) => T): T {
    return this.child({ kind: mode.kind, name: mode.name, base: mode.line || 1 }, [], tty, () => body((n) => (this.modes.at(-1)!.line = n)));
  }

  /** Runs one command line typed at the prompt (or given as one line), its output through say; returns its status. */
  runLine(line: string): number {
    const parsed = parseLine(line);
    if (!parsed.ok) {
      this.say("err", `${parsed.message.replace(/^bash: /, `${this.errName()}: `)}\n`);
      this.status = 2;
      return 2;
    }
    return this.runItems(parsed.items, TERM_IO());
  }

  /** Runs parsed items as one command read by the shell: an error in an expansion stops the rest of them. */
  runItems(items: Item[], io: IO): number {
    try {
      return this.interp.runList(items, io);
    } catch (e) {
      if (e instanceof AbortLine) {
        if (e.message) this.interp.error(io, e.message);
        if (e.note) this.interp.note(io, e.note);
        this.status = e.status;
        if (e.exits && !this.interactive()) throw new ExitSignal(e.status);
        return e.status;
      }
      if (e instanceof LoopSignal || e instanceof ReturnSignal) return this.status;
      if (e instanceof ExitSignal && this.interactive()) {
        this.status = e.status;
        return e.status;
      }
      throw e;
    }
  }

  /** bash's or dash's words when a redirect can't open its file; returns the status the command gets. */
  redirectFailed(shown: string, error: { code: keyof typeof ERROR_TEXT; denial?: Denial }, say: (s: "err" | "note", t: string) => void): number {
    say("err", this.dash() ? `${this.errName()}: cannot create ${shown}: ${error.code === "ENOENT" ? "Directory nonexistent" : ERROR_TEXT[error.code]}\n` : `${this.errName()}: ${shown}: ${ERROR_TEXT[error.code]}\n`);
    if (error.denial) say("note", `${this.explain(error.denial)}\n`);
    return this.dash() ? 2 : 1;
  }

  /** While sudo runs a command: the caller's variables, which a shell sudo opens (su) returns to on exit. */
  sudoOuter: { env: Map<string, string>; exported: Set<string> } | null = null;

  /** The environment a program gets, in the order bash builds it (FNV-1 hash of the name, 1024 buckets), `_` last. */
  exportedEnv(program?: string): Map<string, string> {
    const fnv = (name: string) => {
      let h = 0x811c9dc5;
      for (const b of new TextEncoder().encode(name)) {
        h = Math.imul(h, 0x01000193) >>> 0;
        h = (h ^ b) >>> 0;
      }
      return h & 1023;
    };
    const names = [...this.exported].filter((n) => this.env.has(n)).sort((a, b) => fnv(a) - fnv(b) || (a < b ? -1 : 1));
    const out = new Map(names.map((n) => [n, this.env.get(n)!]));
    if (program) out.set("_", program);
    return out;
  }

  /** Runs `body` with the environment `change` makes from the exported one (env NAME=value cmd), then puts it back. */
  withEnvironment<T>(change: (env: Map<string, string>) => void, body: () => T): T {
    const outer = { env: this.env, exported: this.exported };
    const e = this.exportedEnv();
    change(e);
    this.env = new Map([...outer.env].filter(([k]) => !outer.exported.has(k)));
    for (const [k, v] of e) this.env.set(k, v);
    this.exported = new Set(e.keys());
    try {
      return body();
    } finally {
      this.env = outer.env;
      this.exported = outer.exported;
    }
  }

  /** source and .: a file's commands run in this shell, its errors named by the file and line; return leaves it. */
  sourceText(text: string, name: string, args: string[], ctx: CommandContext): number {
    const positional = this.positional;
    if (args.length) this.positional = args;
    this.sourcing++;
    this.modes.push({ kind: "script", name, line: 1, base: 1 });
    const io = ctx.io ?? { input: null, out: { kind: "ctx" as const, ctx, stream: "out" as const }, err: { kind: "ctx" as const, ctx, stream: "err" as const } };
    try {
      const parsed = parseScript(text, true);
      if (!parsed.ok) {
        this.setLine(parsed.line);
        ctx.err(`${this.errName()}: ${parsed.message}\n`);
        if (parsed.text !== undefined) ctx.err(`${this.errName()}: \`${parsed.text}'\n`);
        return 2;
      }
      return this.interp.runList(parsed.items, io);
    } catch (e) {
      if (e instanceof ReturnSignal) return e.status;
      if (e instanceof AbortLine) {
        if (e.message) ctx.err(`${e.message}\n`);
        if (e.note) ctx.note(e.note);
        return e.status;
      }
      throw e;
    } finally {
      this.modes.pop();
      this.sourcing--;
      if (args.length) this.positional = positional;
    }
  }

  /** Runs `body` as another user, as a program sudo started keeps running as root after sudo itself returns. */
  asUser<T>(user: string, body: () => T): T {
    const before = this.user;
    this.user = user;
    try {
      return body();
    } finally {
      this.user = before;
    }
  }

  /** Whether a name is a builtin of this shell, not a program in PATH. */
  isBuiltin(name: string): boolean {
    return !!COMMANDS.get(name)?.builtin;
  }

  /** Bash's pathname expansion: each folder on the way listed and matched, the results sorted; no match leaves it typed. */
  glob(pattern: string): string[] {
    const who = this.who();
    const absolute = pattern.startsWith("/");
    const segments = pattern.split("/").filter((seg, i) => seg || i === 0);
    let found: string[] = [absolute ? "/" : ""];
    for (const [i, seg] of segments.entries()) {
      if (i === 0 && absolute) continue;
      const next: string[] = [];
      for (const base of found) {
        const join = (name: string) => (base === "" ? name : base.endsWith("/") ? `${base}${name}` : `${base}/${name}`);
        if (!hasGlob(seg)) {
          const path = join(unescape(seg));
          if (this.fs.lookup(this.resolve(path), who, false).ok) next.push(path);
          continue;
        }
        const listed = this.fs.list(this.resolve(base || "."), who);
        if (!listed.ok) continue;
        for (const [name] of listed.entries) if (fnmatch(seg, name, { period: true, pathname: true })) next.push(join(name));
      }
      found = next;
    }
    return found.length ? found.sort(byName) : [unescape(pattern)];
  }

  /** Which shell a script's #! line asks for: bash, sh, or null for another language or no #! line. */
  private scriptShell(path: string): "bash" | "sh" | null {
    const found = this.fs.lookup(path, this.who());
    if (!found.ok || found.node.kind !== "file") return null;
    // A text file with no #! line runs as a bash script: the kernel won't run it, so bash reads it itself.
    if (!found.node.content?.startsWith("#!")) return found.node.content !== undefined && !found.node.content.startsWith("\u007fELF") ? "bash" : null;
    const first = found.node.content.split("\n")[0]!.trim();
    if (!/^#!\s*(\/usr)?\/bin\/(env\s+)?(bash|sh|dash)\b/.test(first)) return null;
    return /(^|\/|\s)(sh|dash)$/.test(first) ? "sh" : "bash";
  }

  /** Finds the command (a builtin, a path, or a program in PATH), parses its options and runs it. */
  execArgv(argv: string[], ctx: CommandContext): number {
    const name = argv[0]!;
    let cmd = COMMANDS.get(name);
    if (!cmd?.builtin) {
      const who = this.who();
      let path: string | undefined;
      if (name.includes("/")) {
        const found = this.fs.lookup(this.resolve(name), who);
        if (!found.ok) {
          ctx.err(`${this.errName()}: ${name}: ${this.dash() && found.error.code === "ENOENT" ? "not found" : ERROR_TEXT[found.error.code]}\n`);
          if (found.error.denial) ctx.note(this.explain(found.error.denial));
          return found.error.code === "EACCES" ? 126 : 127;
        }
        if (found.node.kind === "dir") {
          ctx.err(`${this.errName()}: ${name}: ${this.dash() ? "Permission denied" : "Is a directory"}\n`);
          return 126;
        }
        if (!this.fs.can(found.node, who, "exec")) {
          ctx.err(`${this.errName()}: ${name}: Permission denied\n`);
          ctx.note(this.explain({ path: found.real, need: "run", node: found.node }));
          return 126;
        }
        path = found.real;
      } else if (!this.env.get("PATH")) {
        // With no PATH, bash looks in the folder you're in, and says the file isn't there.
        const here = this.fs.lookup(this.resolve(name), who);
        if (!here.ok || here.node.kind !== "file" || !this.fs.can(here.node, who, "exec")) {
          ctx.err(`${this.errName()}: ${name}: No such file or directory\n`);
          ctx.note("PATH is empty, so bash looks only in the folder you're in. Put it back: export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin");
          return 127;
        }
        path = here.real;
      } else {
        const hashed = this.hash.get(name);
        const still = hashed && this.fs.lookup(hashed.path, who).ok;
        path = still ? hashed.path : this.findPrograms(name)[0];
        if (path) this.hash.set(name, { path, hits: (still ? hashed.hits : 0) + 1 });
      }
      if (!path) {
        ctx.err(`${this.errName()}: ${name}: ${this.dash() ? "not found" : "command not found"}\n`);
        const assign = argv[1]?.startsWith("=") && /^[A-Za-z_][A-Za-z0-9_]*$/.test(name);
        const pkg = REPO.find((p) => p.files.some((f) => f.path === `/usr/bin/${name}`));
        ctx.note(
          pkg
            ? `${name} isn't installed on this server; the ${pkg.name} package has it: sudo apt install ${pkg.name}`
            : assign
            ? `To set a variable, leave out the spaces: ${name}=${argv[1]!.slice(1) || argv[2] || "value"}. With spaces, bash runs ${name} as a command, with ${argv.slice(1).join(" and ")} as its arguments.`
            : name === "netstat"
            ? "netstat comes from net-tools, which Ubuntu no longer installs; ss shows the same: ss -tlnp is the old netstat -tlnp."
            : EDITORS.has(name)
              ? `${name} is a text editor, and this practice shell has none. Write a file with cat > notes.txt <<'EOF' (then the lines, then EOF), or add a line with echo 'text' >> notes.txt.`
              : `This practice shell has: ${this.commandNames().join(" ")}`,
        );
        return 127;
      }
      cmd = COMMANDS.get(basename(path));
      if (cmd?.program) cmd = cmd.program;
      if (!cmd || cmd.builtin) {
        // A script's #! line names its interpreter: bash and sh scripts run here, line by line.
        const script = this.scriptShell(path);
        if (script) return runScript(this, name, path, argv.slice(1), ctx, script === "sh");
        ctx.err(`${this.errName()}: ${name}: cannot execute: this practice shell can't run it\n`);
        const found = this.fs.lookup(path, who);
        const first = found.ok && found.node.content?.startsWith("#!") ? found.node.content.split("\n")[0] : null;
        if (first) ctx.note(`This practice shell runs bash and sh scripts; this one's first line, ${first}, asks for another language.`);
        return 126;
      }
    }
    return this.invoke(cmd, argv.slice(1), ctx);
  }

  /** Parses a found command's words with its spec and runs it, or prints the option error bash or the tool would. */
  private invoke(cmd: Command, args: string[], ctx: CommandContext): number {
    if (cmd.raw) return cmd.run(ctx, new Set(), args, new Map());
    const old = cmd.obsolete?.(args);
    const words = old ? old.words : args;
    const parsed = parseArgs(cmd.name, cmd.spec, words);
    if (!parsed.ok) {
      if (cmd.builtin) {
        const known = cmd.spec.flags ?? {};
        const word = words.find((w) => w.startsWith("-") && w !== "-" && w !== "--" && (w.startsWith("--") || [...w.slice(1)].some((c) => !known[c]))) ?? "";
        const bad = word.startsWith("--") ? word : `-${[...word.slice(1)].find((c) => !known[c]) ?? ""}`;
        ctx.err(`${this.errName()}: ${cmd.name}: ${bad}: invalid option\n${cmd.name}: usage: ${cmd.usage ?? cmd.name}\n`);
      } else if (cmd.optionError) {
        const custom = cmd.optionError(parsed.message);
        ctx.err(custom.text);
        return custom.status;
      } else ctx.err(`${parsed.message}\nTry '${cmd.name} --help' for more information.\n`);
      return 2;
    }
    return cmd.run(ctx, parsed.flags, parsed.operands, parsed.values);
  }
}

/** A fresh shop server, logged in as dev in /home/dev unless told otherwise. */
export function createShell(options: { user?: string; cwd?: string; machine?: Machine } = {}): Shell {
  const fs = FileSystem.empty(Date.UTC(2026, 8, 15, 8) / 1000);
  const machine = options.machine ?? "server";
  seedMachine(fs, machine);
  const user = options.user ?? "dev";
  const shell = new Shell(fs, user, options.cwd ?? "/", machine);
  shell.systemd = new Systemd(shell);
  startCron(shell);
  shell.cwd = options.cwd ?? shell.home();
  shell.env.set("PWD", shell.cwd);
  // A login runs ~/.profile, which runs ~/.bashrc: PATH gains ~/bin, and the aliases are set.
  shell.sourceProfile();
  return shell;
}

/** A command line split into labelled parts for the breakdown card, from the same specs that run it. */
const GLOB_NOTE = "the shell replaces this with the names that match before the command starts; quote it to pass it on as typed";
/** Whether bash would expand the word as a pattern: a *, ? or [ outside quotes and backslashes. */
const isGlob = (w: Word) => hasGlob(w.parts.map((p) => (p.kind === "text" && !p.quoted ? p.text : "")).join(""));

export function explainLine(terminal: Shell, line: string): Part[] {
  // Inside an ssh session the line runs on the server: explain it there.
  const shell = terminal.active();
  const parsed = parseLine(line.replace(/\r/g, ""));
  if (!parsed.ok && parsed.incomplete) return [{ text: line, role: "unknown", label: "unfinished", note: "bash shows > because this command goes on below; the breakdown covers all of it once it's finished" }];
  if (!parsed.ok) return [{ text: line, role: "unknown", label: "error", note: parsed.message }];
  const ctx = { cwd: shell.cwd, home: shell.home() };
  const parts: Part[] = [];
  // A command's words, labelled by its own spec; for sudo, the command it runs is labelled by that command's spec.
  const label = (first: string, rest: string[]): Part[] => {
    const cmd = COMMANDS.get(basename(first));
    if (!cmd) return [{ text: first, role: "unknown", label: "command", note: "not a command in this practice shell" }, ...rest.map((w) => ({ text: w, role: "operand" as const, label: "argument", note: "" }))];
    const old = cmd.obsolete?.(rest);
    if (old) {
      const [head, ...after] = labelArgs(first, cmd.summary, cmd.spec, rest.slice(1), ctx);
      return [head!, { text: rest[0]!, role: "option", label: "option", note: old.note }, ...after];
    }
    const at = cmd.wraps ? firstOperand(cmd.spec, rest) : rest.length;
    if (at < rest.length) {
      // sudo SHOP_ENV=staging printenv: the VAR=value words before the command are set for it.
      const vars: Part[] = [];
      let k = at;
      for (; k < rest.length - 1 && /^[A-Za-z_][A-Za-z0-9_]*=/.test(rest[k]!); k++) vars.push({ text: rest[k]!, role: "operand", label: "variable", note: `sets ${rest[k]!.slice(0, rest[k]!.indexOf("="))} for the command ${first} runs` });
      return [...labelArgs(first, cmd.summary, cmd.spec, rest.slice(0, at), ctx), ...vars, ...label(rest[k]!, rest.slice(k + 1))];
    }
    return labelArgs(first, cmd.summary, cmd.spec, rest, ctx);
  };
  parsed.items.forEach((item, i) => {
    item.pipeline.forEach((command, k) => {
      if (k > 0) parts.push({ text: "|", role: "operator", label: OPERATOR["|"][0], note: OPERATOR["|"][1] });
      if (command.kind !== "simple") {
        const [word, note] = KEYWORD[command.kind];
        parts.push({ text: word, role: "operator", label: "keyword", note });
        for (const s of simples([{ pipeline: [command], bang: false, line: 1 }])) parts.push(...simpleParts(s));
        return;
      }
      parts.push(...simpleParts(command));
    });
    if (item.then && item.then !== "\n" && i < parsed.items.length - 1) parts.push({ text: item.then, role: "operator", label: OPERATOR[item.then][0], note: OPERATOR[item.then][1] });
  });
  return parts;

  function simpleParts(simple: Simple): Part[] {
      const out: Part[] = [];
      for (const a of simple.assigns) out.push({ text: `${a.name}${a.append ? "+=" : "="}${a.value.raw}`, role: "operand", label: "variable", note: `sets ${a.name}${simple.words.length ? " for this command only" : " in this shell"}` });
      const [first, ...rest] = simple.words.map((w) => w.raw);
      const from = out.length;
      if (first !== undefined) out.push(...label(first, rest));
      // The command never sees an unquoted pattern, only the names it expands to, so its own note for the word would mislead.
      const globs = new Set(simple.words.slice(1).filter(isGlob).map((w) => w.raw));
      for (let j = from; j < out.length; j++) if (out[j]!.role === "operand" && globs.has(out[j]!.text)) out[j] = { ...out[j]!, note: GLOB_NOTE };
      for (const r of simple.redirects) {
        out.push({ text: r.op, role: "redirect", label: "redirect", note: REDIRECT[r.op][0] });
        if (r.target) out.push({ text: r.target.raw, role: "operand", label: r.op === "<<" || r.op === "<<-" ? "end marker" : r.op === "<<<" ? "text" : "file", note: REDIRECT[r.op][1] });
      }
      return out;
  }
}
