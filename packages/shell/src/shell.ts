import { labelArgs, parseArgs, type Part } from "./args";
import { COMMANDS, type Command, type CommandContext } from "./commands";
import { ERROR_TEXT } from "./commands/basic";
import { FileSystem, type Denial, type Who } from "./fs";
import { seedMachine } from "./machine";
import { parseLine, type Redirect, type Simple, type Word } from "./parse";
import { accounts, explainDenial } from "./users";

/** The practice machine's clock: 2026-11-01 10:00:00 UTC, the same instant as the API shop's. */
export const NOW = 1793527200;

export interface Chunk {
  stream: "out" | "err" | "note";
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
  /** A pager less opened: the terminal pages through it until q. */
  pager?: { name: string; text: string };
}

type Sink = { kind: "term" } | { kind: "pipe" } | { kind: "file"; path: string; shown: string };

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
};

const basename = (p: string) => p.slice(p.lastIndexOf("/") + 1);

export class Shell {
  host: string;
  env: Map<string, string>;
  /** $?: the last command's exit status. */
  status = 0;
  now = NOW;
  /** Set by clear; read once by the line that ran it. */
  clearRequested = false;
  /** Set by less in a terminal; read once by the line that ran it. */
  pagerRequested: { name: string; text: string } | null = null;

  constructor(
    readonly fs: FileSystem,
    public user: string,
    public cwd: string,
  ) {
    this.host = (fs.lstat("/etc/hostname")?.content ?? "localhost").trim();
    this.env = new Map([
      ["HOME", this.home()],
      ["USER", user],
      ["LOGNAME", user],
      ["PATH", "/usr/local/bin:/usr/bin:/bin"],
      ["PWD", cwd],
      ["SHELL", "/bin/bash"],
      ["HOSTNAME", this.host],
      ["LANG", "C.UTF-8"],
      ["TERM", "xterm-256color"],
    ]);
  }

  who(): Who {
    return accounts(this.fs).who(this.user) ?? { uid: 65534, gids: [65534] };
  }

  home(): string {
    return accounts(this.fs).home(this.user) ?? "/";
  }

  /** New files get 0o664 for users, 0o644 for root, as Ubuntu's login.defs sets the umask. */
  umask(): number {
    return this.who().uid === 0 ? 0o022 : 0o002;
  }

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
    const home = this.home();
    const where = this.cwd === home ? "~" : this.cwd.startsWith(`${home}/`) ? `~${this.cwd.slice(home.length)}` : this.cwd;
    return `${this.user}@${this.host}:${where}${this.who().uid === 0 ? "#" : "$"} `;
  }

  command(name: string): Command | undefined {
    return COMMANDS.get(name);
  }

  commandNames(): string[] {
    return [...COMMANDS.keys()].sort();
  }

  /** Every executable file called `name` in the folders of PATH, in order. */
  findPrograms(name: string): string[] {
    if (name.includes("/")) return [];
    const who = this.who();
    const out: string[] = [];
    for (const dir of (this.env.get("PATH") ?? "").split(":")) {
      if (!dir) continue;
      const path = `${dir.replace(/\/$/, "")}/${name}`;
      const found = this.fs.lookup(path, who);
      if (found.ok && found.node.kind === "file" && this.fs.can(found.node, who, "exec") && !out.includes(path)) out.push(path);
    }
    return out;
  }

  /** Runs a pasted block line by line, dropping Windows' \r. */
  runAll(text: string): RunResult[] {
    return text.split("\n").map((l) => this.run(l));
  }

  run(raw: string): RunResult {
    const line = raw.replace(/\r/g, "");
    const prompt = this.prompt();
    const chunks: Chunk[] = [];
    const say = (stream: Chunk["stream"], text: string) => {
      if (!text) return;
      const last = chunks.at(-1);
      if (last?.stream === stream) last.text += text;
      else chunks.push({ stream, text });
    };
    const parsed = parseLine(line);
    if (!parsed.ok) {
      say("err", `${parsed.message}\n`);
      this.status = 2;
    } else {
      parsed.items.forEach((item, i) => {
        const before = parsed.items[i - 1]?.then;
        if (before === "&&" && this.status !== 0) return;
        if (before === "||" && this.status === 0) return;
        let input: string | null = null;
        item.pipeline.forEach((simple, k) => {
          const last = k === item.pipeline.length - 1;
          const r = this.runSimple(simple, input, last, say);
          input = r.piped;
          this.status = r.status;
        });
      });
    }
    const clear = this.clearRequested;
    const pager = this.pagerRequested;
    this.clearRequested = false;
    this.pagerRequested = null;
    const text = (s: Chunk["stream"]) => chunks.filter((c) => c.stream === s).map((c) => c.text).join("");
    return { line, prompt, chunks, stdout: text("out"), stderr: text("err"), exit: this.status, cwd: this.cwd, clear, ...(pager ? { pager } : {}) };
  }

  /** Expands a word: ~ to home, variables to their values. Unquoted variables split on blanks; an empty one vanishes. */
  private expand(word: Word): string[] {
    let s = "";
    let split = false;
    for (const p of word.parts) {
      if (p.kind === "tilde") s += this.home();
      else if (p.kind === "text") s += p.text;
      else {
        s += p.name === "?" ? String(this.status) : (this.env.get(p.name) ?? "");
        if (!p.quoted) split = true;
      }
    }
    if (!split) return [s];
    if (word.parts.every((p) => p.kind === "var" && !p.quoted)) return s.split(/[ \t\n]+/).filter(Boolean);
    return [s];
  }

  private runSimple(simple: Simple, stdin: string | null, last: boolean, say: (s: Chunk["stream"], t: string) => void): { status: number; piped: string | null } {
    const argv = simple.words.flatMap((w) => this.expand(w));
    const who = this.who();
    let input = stdin;
    let out: Sink = last ? { kind: "term" } : { kind: "pipe" };
    let err: Sink = { kind: "term" };
    const fail = (status: number) => ({ status, piped: last ? null : "" });

    // Redirects are set up in order, before the command runs, as bash opens them.
    for (const r of simple.redirects) {
      if (r.op === "2>&1") {
        err = out;
        continue;
      }
      const shown = this.expand(r.target!).join(" ");
      const path = this.resolve(shown);
      if (r.op === "<") {
        const read = this.fs.read(path, who);
        if (!read.ok) return this.redirectFailed(shown, read.error, say, fail);
        input = read.content;
        continue;
      }
      const opened = this.fs.write(path, "", who, this.now, { umask: this.umask(), append: r.op.endsWith(">>") });
      if (!opened.ok) return this.redirectFailed(shown, opened.error, say, fail);
      const sink: Sink = { kind: "file", path, shown };
      if (r.op.startsWith("2")) err = sink;
      else out = sink;
    }
    if (!argv.length) return { status: 0, piped: last ? null : "" };

    let piped = "";
    const files = new Map<string, string>();
    const emit = (sink: Sink, stream: "out" | "err", text: string) => {
      if (sink.kind === "term") say(stream, text);
      else if (sink.kind === "pipe") piped += text;
      else files.set(sink.path, (files.get(sink.path) ?? "") + text);
    };
    const ctx: CommandContext = {
      shell: this,
      stdin: input,
      out: (t) => emit(out, "out", t),
      err: (t) => emit(err, "err", t),
      note: (t) => say("note", t.endsWith("\n") ? t : `${t}\n`),
      tty: out.kind === "term",
      page: (name, text) => {
        this.pagerRequested = { name, text };
      },
    };
    const status = this.exec(argv, ctx);
    for (const [path, text] of files) if (text) this.fs.write(path, text, who, this.now, { umask: this.umask(), append: true });
    return { status, piped: last ? null : piped };
  }

  private redirectFailed(shown: string, error: { code: keyof typeof ERROR_TEXT; denial?: Denial }, say: (s: Chunk["stream"], t: string) => void, fail: (s: number) => { status: number; piped: string | null }) {
    say("err", `bash: ${shown}: ${ERROR_TEXT[error.code]}\n`);
    if (error.denial) say("note", `${this.explain(error.denial)}\n`);
    return fail(1);
  }

  /** Finds the command (a builtin, a path, or a program in PATH), parses its options and runs it. */
  private exec(argv: string[], ctx: CommandContext): number {
    const name = argv[0]!;
    let cmd = COMMANDS.get(name);
    if (!cmd?.builtin) {
      const who = this.who();
      let path: string | undefined;
      if (name.includes("/")) {
        const found = this.fs.lookup(this.resolve(name), who);
        if (!found.ok) {
          ctx.err(`bash: ${name}: ${ERROR_TEXT[found.error.code]}\n`);
          if (found.error.denial) ctx.note(this.explain(found.error.denial));
          return found.error.code === "EACCES" ? 126 : 127;
        }
        if (found.node.kind === "dir") {
          ctx.err(`bash: ${name}: Is a directory\n`);
          return 126;
        }
        if (!this.fs.can(found.node, who, "exec")) {
          ctx.err(`bash: ${name}: Permission denied\n`);
          ctx.note(this.explain({ path: found.real, need: "run", node: found.node }));
          return 126;
        }
        path = found.real;
      } else path = this.findPrograms(name)[0];
      if (!path) {
        ctx.err(`bash: ${name}: command not found\n`);
        ctx.note(`This practice shell has: ${this.commandNames().join(" ")}`);
        return 127;
      }
      cmd = COMMANDS.get(basename(path));
      if (!cmd || cmd.builtin) {
        ctx.err(`bash: ${name}: cannot execute: this practice shell can't run it\n`);
        return 126;
      }
    }
    const old = cmd.obsolete?.(argv.slice(1));
    const words = old ? old.words : argv.slice(1);
    const parsed = parseArgs(cmd.name, cmd.spec, words);
    if (!parsed.ok) {
      if (cmd.builtin) {
        const known = cmd.spec.flags ?? {};
        const word = words.find((w) => w.startsWith("-") && w !== "-" && w !== "--" && (w.startsWith("--") || [...w.slice(1)].some((c) => !known[c]))) ?? "";
        const bad = word.startsWith("--") ? word : `-${[...word.slice(1)].find((c) => !known[c]) ?? ""}`;
        ctx.err(`bash: ${cmd.name}: ${bad}: invalid option\n${cmd.name}: usage: ${cmd.usage ?? cmd.name}\n`);
      } else ctx.err(`${parsed.message}\nTry '${cmd.name} --help' for more information.\n`);
      return 2;
    }
    return cmd.run(ctx, parsed.flags, parsed.operands, parsed.values);
  }
}

/** A fresh shop server, logged in as dev in /home/dev unless told otherwise. */
export function createShell(options: { user?: string; cwd?: string } = {}): Shell {
  const fs = FileSystem.empty(Date.UTC(2026, 8, 15, 8) / 1000);
  seedMachine(fs);
  const user = options.user ?? "dev";
  const shell = new Shell(fs, user, options.cwd ?? "/");
  shell.cwd = options.cwd ?? shell.home();
  shell.env.set("PWD", shell.cwd);
  return shell;
}

/** A command line split into labelled parts for the breakdown card, from the same specs that run it. */
export function explainLine(shell: Shell, line: string): Part[] {
  const parsed = parseLine(line.replace(/\r/g, ""));
  if (!parsed.ok) return [{ text: line, role: "unknown", label: "error", note: parsed.message }];
  const ctx = { cwd: shell.cwd, home: shell.home() };
  const parts: Part[] = [];
  parsed.items.forEach((item, i) => {
    item.pipeline.forEach((simple, k) => {
      if (k > 0) parts.push({ text: "|", role: "operator", label: OPERATOR["|"][0], note: OPERATOR["|"][1] });
      const [first, ...rest] = simple.words.map((w) => w.raw);
      if (first !== undefined) {
        const cmd = COMMANDS.get(basename(first));
        const old = cmd?.obsolete?.(rest);
        if (cmd && old) {
          const [head, ...after] = labelArgs(first, cmd.summary, cmd.spec, rest.slice(1), ctx);
          parts.push(head!, { text: rest[0]!, role: "option", label: "option", note: old.note }, ...after);
        } else parts.push(...(cmd ? labelArgs(first, cmd.summary, cmd.spec, rest, ctx) : [{ text: first, role: "unknown" as const, label: "command", note: "not a command in this practice shell" }, ...rest.map((w) => ({ text: w, role: "operand" as const, label: "argument", note: "" }))]));
      }
      for (const r of simple.redirects) {
        parts.push({ text: r.op, role: "redirect", label: "redirect", note: REDIRECT[r.op][0] });
        if (r.target) parts.push({ text: r.target.raw, role: "operand", label: "file", note: REDIRECT[r.op][1] });
      }
    });
    if (item.then && i < parsed.items.length - 1) parts.push({ text: item.then, role: "operator", label: OPERATOR[item.then][0], note: OPERATOR[item.then][1] });
  });
  return parts;
}
