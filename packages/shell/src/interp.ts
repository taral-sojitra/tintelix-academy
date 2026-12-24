/**
 * The interpreter: runs what parse.ts reads, the way bash runs it, at the prompt, in scripts, in `bash -c`, for
 * `source` and for cron. Output goes to sinks (the terminal, a buffer for a pipe or `$( )`, a file for a redirect,
 * or the command that started a script); input is a cursor, so `read` takes one line and leaves the rest.
 */
import { ArithError, evalArith } from "./arith";
import type { CommandContext } from "./commands/types";
import type { Who } from "./fs";
import { escapeGlob, fnmatch, hasGlob, patternRegex, unescape } from "./glob";
import { parseScript, type Command, type Item, type Redirect, type Simple, type Word, type WordPart } from "./parse";
import type { Shell } from "./shell";

export class ExitSignal {
  constructor(readonly status: number) {}
}
export class ReturnSignal {
  constructor(readonly status: number) {}
}
export class LoopSignal {
  constructor(
    readonly kind: "break" | "continue",
    public n: number,
  ) {}
}
/** An error that stops the rest of what was read as one command (a line at the prompt, a line of a script). */
export class AbortLine {
  constructor(
    readonly message: string,
    readonly status = 1,
    readonly note?: string,
    /** bash ends a non-interactive shell here (an unbound variable with set -u). */
    readonly exits = false,
  ) {}
}

/** Where output goes; a terminal sink remembers whether it's the screen's output or its errors (2>&1 makes errors output). */
export type Sink = { kind: "term"; stream: "out" | "err" } | { kind: "buffer"; text: string } | { kind: "file"; path: string; who: Who } | { kind: "ctx"; ctx: CommandContext; stream: "out" | "err" };
export const TERM_IO = (): IO => ({ input: null, out: { kind: "term", stream: "out" }, err: { kind: "term", stream: "err" } });
export interface Input {
  text: string;
  pos: number;
  file: boolean;
}
export interface IO {
  input: Input | null;
  out: Sink;
  err: Sink;
}

/** One field being built during expansion: its text, the pattern form (quoted parts escaped), and whether a quote made it. */
interface Field {
  text: string;
  pattern: string;
  quoted: boolean;
  glob: boolean;
}

const DEFAULT_IFS = " \t\n";

/** How many commands one line typed at the prompt may run before the practice terminal stops it, as Ctrl+C would. */
export const STEP_LIMIT = 10000;
/** A line that ran past STEP_LIMIT: unwinds everything, scripts and functions included, back to the prompt. */
export class Runaway {}

export class Interp {
  constructor(readonly sh: Shell) {}

  /** Commands run since the line at the prompt started; run() sets it back to 0. */
  steps = 0;

  /** Counts one command or loop round, and stops the line once it has run too many. */
  tick(): void {
    if (++this.steps > STEP_LIMIT) throw new Runaway();
  }

  // ---- output ------------------------------------------------------------------------------------------------------

  emit(sink: Sink, stream: "out" | "err" | "match", text: string) {
    if (!text) return;
    const sh = this.sh;
    if (sink.kind === "term") sh.say(sink.stream === "err" ? "err" : stream === "match" ? "match" : "out", text);
    else if (sink.kind === "buffer") sink.text += text;
    else if (sink.kind === "ctx") (sink.stream === "err" ? sink.ctx.err : stream === "match" ? sink.ctx.mark : sink.ctx.out)(text);
    else sh.fs.write(sink.path, text, sink.who, sh.now, { umask: sh.umask(), append: true });
  }

  note(io: IO, text: string) {
    const t = text.endsWith("\n") ? text : `${text}\n`;
    if (io.err.kind === "term") this.sh.say("note", t);
    else if (io.err.kind === "ctx") io.err.ctx.note(t);
  }

  error(io: IO, text: string) {
    this.emit(io.err, "err", text.endsWith("\n") ? text : `${text}\n`);
  }

  tty(sink: Sink): boolean {
    return sink.kind === "term" ? this.sh.ttyOut : sink.kind === "ctx" ? sink.ctx.tty : false;
  }

  // ---- lists, pipelines, commands ----------------------------------------------------------------------------------

  /** Runs a list; returns the last status. An && or || skips what its status says to skip. */
  runList(items: Item[], io: IO): number {
    const sh = this.sh;
    for (let k = 0; k < items.length; k++) {
      const item = items[k]!;
      const before = items[k - 1]?.then;
      if (before === "&&" && sh.status !== 0) continue;
      if (before === "||" && sh.status === 0) continue;
      // set -e leaves alone a command whose status something tests: the left of && or ||, and after !.
      const tested = item.then === "&&" || item.then === "||" || item.bang;
      if (tested) sh.condDepth++;
      try {
        sh.status = this.runPipeline(item, io);
      } finally {
        if (tested) sh.condDepth--;
      }
      // A loop, group or if whose body didn't stop the shell failed only where set -e was ignored (false && x): bash
      // goes on. A function call or ( ) still stops it.
      const only = item.pipeline.length === 1 ? item.pipeline[0]!.kind : "";
      const ignored = ["if", "for", "cfor", "while", "until", "group"].includes(only);
      if (sh.options.errexit && sh.status !== 0 && !tested && !ignored && sh.condDepth === 0) throw new ExitSignal(sh.status);
    }
    return sh.status;
  }

  /** A list whose status is being tested (if, while, until): set -e doesn't fire inside it. */
  testList(items: Item[], io: IO): number {
    this.sh.condDepth++;
    try {
      return this.runList(items, io);
    } finally {
      this.sh.condDepth--;
    }
  }

  runPipeline(item: Item, io: IO): number {
    const sh = this.sh;
    const n = item.pipeline.length;
    let status: number;
    if (n === 1) status = this.runCommand(item.pipeline[0]!, io, { pid: sh.nextPid, pipeline: null });
    else {
      // Bash starts a pipeline's commands together, each in its own copy of the shell: each gets the next PID, ps sees
      // the others, and a variable set in one is gone afterwards.
      const members = item.pipeline.map((c, k) => ({ pid: sh.nextPid + k, argv: c.kind === "simple" ? this.preview(c) : ["bash"] }));
      let input = io.input;
      const statuses: number[] = [];
      item.pipeline.forEach((cmd, k) => {
        const last = k === n - 1;
        const out: Sink = last ? io.out : { kind: "buffer", text: "" };
        const saved = sh.snapshot();
        try {
          statuses.push(this.runCommand(cmd, { input, out, err: io.err }, { pid: members[k]!.pid, pipeline: members }));
        } catch (e) {
          if (!(e instanceof ExitSignal)) throw e;
          statuses.push(e.status);
        } finally {
          sh.restore(saved);
        }
        input = out.kind === "buffer" ? { text: out.text, pos: 0, file: false } : null;
      });
      status = sh.options.pipefail ? ([...statuses].reverse().find((s) => s !== 0) ?? 0) : statuses.at(-1)!;
    }
    return item.bang ? (status === 0 ? 1 : 0) : status;
  }

  /** The words a pipeline member would run, for ps; expansion errors and side effects are left to the real run. */
  private preview(c: Simple): string[] {
    return c.words.map((w) => w.parts.map((p) => (p.kind === "text" ? p.text : p.kind === "tilde" ? this.sh.home() : p.kind === "var" ? (this.param(p.name) ?? "") : "")).join(""));
  }

  runCommand(cmd: Command, io: IO, place: { pid: number; pipeline: { pid: number; argv: string[] }[] | null }): number {
    const sh = this.sh;
    if (cmd.kind === "simple") return this.runSimple(cmd, io, place);
    this.track(cmd.line);
    if (cmd.kind === "function") {
      sh.functions.set(cmd.name, cmd);
      return 0;
    }
    const opened = this.openRedirects(cmd.redirects, io);
    if (typeof opened === "number") return opened;
    const inner = opened;
    switch (cmd.kind) {
      case "if": {
        for (const b of cmd.branches) if (this.testList(b.cond, inner) === 0) return this.runList(b.body, inner);
        return cmd.otherwise ? this.runList(cmd.otherwise, inner) : 0;
      }
      case "for": {
        const words = cmd.words ? this.expandWords(cmd.words, inner) : [...sh.positional];
        let status = 0;
        sh.loopDepth++;
        try {
          for (const w of words) {
            this.tick();
            sh.setVar(cmd.name, w);
            try {
              status = this.runList(cmd.body, inner);
            } catch (e) {
              const r = this.loopSignal(e);
              if (r === "break") break;
            }
          }
        } finally {
          sh.loopDepth--;
        }
        return status;
      }
      case "cfor": {
        // for ((init; cond; step)): an empty condition is true.
        let status = 0;
        sh.loopDepth++;
        try {
          if (cmd.init.trim()) this.arith(this.expandArithText(cmd.init, inner), inner);
          for (;;) {
            this.tick();
            if (cmd.cond.trim() && this.arith(this.expandArithText(cmd.cond, inner), inner) === 0) break;
            try {
              status = this.runList(cmd.body, inner);
            } catch (e) {
              const r = this.loopSignal(e);
              if (r === "break") break;
            }
            if (cmd.step.trim()) this.arith(this.expandArithText(cmd.step, inner), inner);
          }
        } finally {
          sh.loopDepth--;
        }
        sh.status = status;
        return status;
      }
      case "while":
      case "until": {
        let status = 0;
        sh.loopDepth++;
        try {
          for (;;) {
            this.tick();
            const c = this.testList(cmd.cond, inner);
            if ((cmd.kind === "while") !== (c === 0)) break;
            try {
              status = this.runList(cmd.body, inner);
            } catch (e) {
              const r = this.loopSignal(e);
              if (r === "break") break;
            }
          }
        } finally {
          sh.loopDepth--;
        }
        sh.status = status;
        return status;
      }
      case "group":
        return this.runList(cmd.body, inner);
      case "subshell": {
        const saved = sh.snapshot();
        sh.subshells++;
        try {
          return this.runList(cmd.body, inner);
        } catch (e) {
          if (e instanceof ExitSignal) return e.status;
          throw e;
        } finally {
          sh.subshells--;
          sh.restore(saved);
        }
      }
      case "arith":
        return this.arith(this.expandArithText(cmd.expr, inner), inner) !== 0 ? 0 : 1;
      case "test": {
        const words = cmd.words.map((w, k) => ({ text: this.expandOne(w, inner), pattern: k > 0 && isPatternSide(cmd.words, k) ? this.patternOf(w, inner) : null }));
        const r = doubleBracket(sh, words);
        if (typeof r === "string") {
          this.error(inner, `${sh.errName()}: ${r}`);
          return 2;
        }
        return r ? 0 : 1;
      }
      case "unsupported":
        this.note(inner, UNSUPPORTED[cmd.feature] ?? `This practice shell's bash has no ${cmd.feature}.`);
        return 1;
    }
  }

  /** Handles break and continue for the innermost loop; returns what this loop should do, or rethrows for an outer one. */
  private loopSignal(e: unknown): "break" | "continue" {
    if (!(e instanceof LoopSignal)) throw e;
    if (e.n > 1) {
      e.n--;
      throw e;
    }
    return e.kind;
  }

  /** Sets the line errors name, in a script: the line the command started on. */
  track(line: number) {
    if (!this.frozen) this.sh.setLine(line);
  }

  /** Inside $( ), errors still name the line the outer command is on. */
  private frozen = 0;

  runSimple(s: Simple, io: IO, place: { pid: number; pipeline: { pid: number; argv: string[] }[] | null }): number {
    const sh = this.sh;
    this.tick();
    this.track(s.line);
    sh.lastSubStatus = null;
    let words = s.words;
    if (sh.interactive() && words.length) words = this.aliased(words);
    const argv = this.expandWords(words, io);
    const values = s.assigns.map((a) => {
      if (a.value.raw.startsWith("(")) throw new AbortLine("", 1, "This practice shell's bash has no arrays: keep one value per variable, or a list of words in one (x=\"a b c\") to loop over.");
      return { name: a.name, append: a.append, value: this.expandAssign(a.value, io) };
    });
    if (sh.options.xtrace) {
      const ps4 = sh.env.get("PS4") ?? "+ ";
      for (const v of values) this.emit(io.err, "err", `${ps4}${v.name}${v.append ? "+=" : "="}${quoteTrace(v.value)}\n`);
      if (argv.length) this.emit(io.err, "err", `${ps4}${argv.map(quoteTrace).join(" ")}\n`);
    }
    const opened = this.openRedirects(s.redirects, io);
    if (typeof opened === "number") return opened;
    if (!argv.length) {
      for (const v of values) {
        if (sh.readonly.has(v.name)) {
          this.error(io, `${sh.errName()}: ${v.name}: readonly variable`);
          return 1;
        }
        sh.setVar(v.name, v.append ? (sh.env.get(v.name) ?? "") + v.value : v.value);
      }
      return sh.lastSubStatus ?? 0;
    }
    // A variable set in front of a command is for that command only, and exported to it.
    const fn = sh.functions.get(argv[0]!);
    const builtin = !fn && sh.isBuiltin(argv[0]!);
    const before = values.map((v) => ({ name: v.name, value: sh.env.get(v.name), exported: sh.exported.has(v.name) }));
    for (const v of values) {
      sh.env.set(v.name, v.append ? (sh.env.get(v.name) ?? "") + v.value : v.value);
      if (!fn && !builtin) sh.exported.add(v.name);
    }
    try {
      if (fn) return this.callFunction(fn, argv, opened);
      return this.runArgv(argv, opened, place);
    } finally {
      for (const b of before.reverse()) {
        if (b.value === undefined) sh.env.delete(b.name);
        else sh.env.set(b.name, b.value);
        if (b.exported) sh.exported.add(b.name);
        else sh.exported.delete(b.name);
      }
      if (values.some((v) => v.name === "PATH")) sh.hash.clear();
    }
  }

  /** Expands an alias in the first word, typed at the prompt, as an interactive bash does. */
  private aliased(words: Word[]): Word[] {
    const first = words[0]!;
    const plain = first.parts.length === 1 && first.parts[0]!.kind === "text" && !first.parts[0]!.quoted;
    const value = plain ? this.sh.aliases.get(first.raw) : undefined;
    if (value === undefined) return words;
    const parsed = parseScript(value);
    const head = parsed.ok && parsed.items.length === 1 && parsed.items[0]!.pipeline.length === 1 ? parsed.items[0]!.pipeline[0]! : null;
    if (!head || head.kind !== "simple") return words;
    return [...head.words, ...words.slice(1)];
  }

  /** Runs a command's words: a builtin, a program, or a script, with a context wired to this command's sinks. */
  runArgv(argv: string[], io: IO, place: { pid: number; pipeline: { pid: number; argv: string[] }[] | null }): number {
    const sh = this.sh;
    const input = io.input;
    let consumed = false;
    const ctx: CommandContext = {
      shell: sh,
      get stdin() {
        if (!input) return null;
        consumed = true;
        return input.text.slice(input.pos);
      },
      stdinFile: input?.file ?? false,
      input,
      io,
      pid: place.pid,
      pipeline: place.pipeline ?? [{ pid: place.pid, argv }],
      out: (t) => this.emit(io.out, "out", t),
      mark: (t) => this.emit(io.out, "match", t),
      err: (t) => this.emit(io.err, "err", t),
      note: (t) => this.note(io, t),
      tty: this.tty(io.out),
      page: (name, text) => {
        sh.pagerRequested = { name, text };
      },
    };
    try {
      return sh.execArgv(argv, ctx);
    } finally {
      if (consumed && input) input.pos = input.text.length;
    }
  }

  callFunction(fn: Extract<Command, { kind: "function" }>, argv: string[], io: IO): number {
    const sh = this.sh;
    if (sh.funcDepth > 200) {
      this.error(io, `${sh.errName()}: ${fn.name}: maximum function nesting level exceeded (200)`);
      return 1;
    }
    const positional = sh.positional;
    sh.positional = argv.slice(1);
    sh.funcDepth++;
    sh.locals.push(new Map());
    try {
      return this.runCommand(fn.body, io, { pid: sh.nextPid, pipeline: null });
    } catch (e) {
      if (e instanceof ReturnSignal) return e.status;
      throw e;
    } finally {
      for (const [name, old] of sh.locals.pop()!) {
        if (old.value === undefined) sh.env.delete(name);
        else sh.env.set(name, old.value);
        if (old.exported) sh.exported.add(name);
        else sh.exported.delete(name);
      }
      sh.funcDepth--;
      sh.positional = positional;
    }
  }

  // ---- redirects ---------------------------------------------------------------------------------------------------

  /** Opens a command's redirects in order, as bash does before the command runs; a status when one fails. */
  openRedirects(redirects: Redirect[], io: IO): IO | number {
    if (!redirects.length) return io;
    const sh = this.sh;
    const who = sh.who();
    let { input, out, err } = io;
    for (const r of redirects) {
      if (r.op === "2>&1") {
        err = out;
        continue;
      }
      if (r.op === ">&2") {
        out = err;
        continue;
      }
      if (r.op === "<<" || r.op === "<<-") {
        input = { text: r.bodyWord ? this.expandOne(r.bodyWord, io, true) : (r.body ?? ""), pos: 0, file: false };
        continue;
      }
      if (r.op === "<<<") {
        input = { text: `${this.expandOne(r.target!, io)}\n`, pos: 0, file: false };
        continue;
      }
      const shown = this.expandWords([r.target!], io).join(" ");
      const path = sh.resolve(shown);
      if (r.op === "<") {
        const read = sh.fs.read(path, who);
        if (!read.ok) return sh.redirectFailed(shown, read.error, (stream, text) => (stream === "note" ? this.note(io, text) : this.emit(err, "err", text)));
        input = { text: read.content, pos: 0, file: true };
        continue;
      }
      if (path === "/dev/null") {
        const sink: Sink = { kind: "buffer", text: "" };
        if (r.op === "&>" || r.op === "&>>") out = err = sink;
        else if (r.op.startsWith("2")) err = sink;
        else out = sink;
        continue;
      }
      const opened = sh.fs.write(path, "", who, sh.now, { umask: sh.umask(), append: r.op.endsWith(">>") });
      if (!opened.ok) return sh.redirectFailed(shown, opened.error, (stream, text) => (stream === "note" ? this.note(io, text) : this.emit(err, "err", text)));
      const sink: Sink = { kind: "file", path, who };
      if (r.op === "&>" || r.op === "&>>") out = err = sink;
      else if (r.op.startsWith("2")) err = sink;
      else out = sink;
    }
    return { input, out, err };
  }

  // ---- expansion ---------------------------------------------------------------------------------------------------

  /** A variable's value by name, specials included; undefined when it isn't set. */
  param(name: string): string | undefined {
    const sh = this.sh;
    switch (name) {
      case "?":
        return String(sh.status);
      case "$":
        return String(this.sh.shellPid);
      case "#":
        return String(sh.positional.length);
      case "@":
      case "*":
        return sh.positional.join(" ");
      case "0":
        return sh.scriptName();
      case "!":
        return undefined;
      case "-":
        return `${sh.options.errexit ? "e" : ""}hB${sh.options.nounset ? "u" : ""}${sh.options.xtrace ? "x" : ""}${sh.interactive() ? "imHs" : ""}`;
      case "UID":
        return String(sh.who().uid);
      case "EUID":
        return String(sh.who().uid);
    }
    if (/^[0-9]+$/.test(name)) return sh.positional[Number(name) - 1];
    return sh.env.get(name);
  }

  private value(name: string, raw: string): string {
    const v = this.param(name);
    if (v === undefined && this.sh.options.nounset && !["@", "*", "!"].includes(name)) throw new AbortLine(`${this.sh.errName()}: ${name}: unbound variable`, 1, undefined, true);
    void raw;
    return v ?? "";
  }

  /** Expands words into fields: braces, ~, variables, $( ), $(( )), splitting at IFS, then file name patterns. */
  expandWords(words: Word[], io: IO): string[] {
    const out: string[] = [];
    for (const w of words) for (const b of braces(w)) out.push(...this.fields(b, io));
    return out;
  }

  /** One word expanded without splitting or patterns, as an assignment, a heredoc or [[ ]] sees it. */
  expandOne(word: Word, io: IO, heredoc = false): string {
    void heredoc;
    let s = "";
    for (const p of word.parts) s += this.partText(p, io, true).join(" ");
    return s;
  }

  private expandAssign(word: Word, io: IO): string {
    return this.expandOne(word, io);
  }

  /** A word as a pattern for [[ == ]] or ${x%…}: its unquoted text keeps * ? [ ] special. */
  patternOf(word: Word, io: IO): string {
    let s = "";
    for (const p of word.parts) {
      const text = this.partText(p, io, true).join(" ");
      s += p.kind === "text" && !p.quoted ? text : p.kind !== "tilde" && !("quoted" in p && p.quoted) && p.kind !== "text" ? text : escapeGlob(text);
    }
    return s;
  }

  /**
   * The text a part stands for. `whole` keeps "$@" as one string; otherwise "$@" gives one entry per parameter, so a
   * word "$@" becomes that many fields.
   */
  private partText(p: WordPart, io: IO, whole: boolean): string[] {
    const sh = this.sh;
    switch (p.kind) {
      case "text":
        return [p.text];
      case "tilde":
        return [sh.env.get("HOME") ?? sh.home()];
      case "sub":
        return [this.capture(p.line, io)];
      case "arith":
        return [String(this.arith(this.expandArithText(p.expr, io), io))];
      case "var":
        if ((p.name === "@" || p.name === "*") && !whole && p.quoted) return p.name === "@" ? [...sh.positional] : [sh.positional.join((sh.env.get("IFS") ?? DEFAULT_IFS)[0] ?? "")];
        return [this.value(p.name, p.name)];
      case "param":
        return [this.paramOp(p, io)];
    }
  }

  private paramOp(p: Extract<WordPart, { kind: "param" }>, io: IO): string {
    const sh = this.sh;
    if (p.op === "unsupported") throw new AbortLine("", 1, `This practice shell's bash does \${x:-default}, \${x:=default}, \${x:+other}, \${#x} and \${x#…} \${x##…} \${x%…} \${x%%…}; ${p.raw} isn't one of them.`);
    const v = this.param(p.name);
    if (p.op === "len") return String(p.name === "@" || p.name === "*" || p.name === "#" ? sh.positional.length : (v ?? "").length);
    const arg = () => (p.arg ? this.expandOne(p.arg, io) : "");
    switch (p.op) {
      case ":-":
        return v ? v : arg();
      case "-":
        return v !== undefined ? v : arg();
      case ":=":
      case "=": {
        if (p.op === ":=" ? !v : v === undefined) {
          const val = arg();
          if (/^[0-9]/.test(p.name)) throw new AbortLine(`${sh.errName()}: $${p.name}: cannot assign in this way`);
          sh.setVar(p.name, val);
          return val;
        }
        return v!;
      }
      case ":+":
        return v ? arg() : "";
      case "+":
        return v !== undefined ? arg() : "";
      case "#":
      case "##":
      case "%":
      case "%%": {
        const s = v ?? (sh.options.nounset ? this.value(p.name, p.raw) : "");
        const pattern = p.arg ? this.patternOf(p.arg, io) : "";
        return trimPattern(s, pattern, p.op);
      }
    }
    return v ?? "";
  }

  /** The fields one word makes. */
  private fields(word: Word, io: IO): string[] {
    const ifs = this.sh.env.get("IFS") ?? DEFAULT_IFS;
    const out: Field[] = [];
    let cur: Field | null = null;
    const start = () => (cur ??= { text: "", pattern: "", quoted: false, glob: false });
    const add = (text: string, quoted: boolean, literal: boolean) => {
      const f = start();
      f.text += text;
      f.pattern += quoted ? escapeGlob(text) : text;
      if (quoted) f.quoted = true;
      if (!quoted && (literal || true) && hasGlob(text)) f.glob = true;
    };
    for (const p of word.parts) {
      if (p.kind === "text") {
        add(p.text, p.quoted, true);
        if (p.quoted && !p.text) start().quoted = true;
        continue;
      }
      if (p.kind === "tilde") {
        add(this.partText(p, io, false)[0]!, true, false);
        continue;
      }
      const quoted = p.quoted;
      const texts = this.partText(p, io, false);
      if (quoted) {
        // "$@": each parameter is its own field; the text before joins the first and the text after the last.
        texts.forEach((t, k) => {
          if (k > 0) {
            if (cur) out.push(cur);
            cur = null;
          }
          add(t, true, false);
        });
        if (!texts.length && p.kind === "var" && p.name === "@") {
          // An empty "$@" makes no field at all, unless other text is in the word.
        }
        continue;
      }
      for (const t of texts) {
        const pieces = splitIFS(t, ifs);
        pieces.forEach((piece, k) => {
          if (piece === null) {
            if (cur) out.push(cur);
            cur = null;
            return;
          }
          if (k > 0 && pieces[k - 1] !== null) {
            if (cur) out.push(cur);
            cur = null;
          }
          add(piece, false, false);
          // Two IFS commas in a row (a,,b) make an empty field, which stays: mark it so it isn't dropped.
          if (!piece) start().quoted = true;
        });
      }
    }
    if (cur) out.push(cur);
    const result: string[] = [];
    for (const f of out) {
      if (!f.text && !f.quoted) continue;
      if (f.glob && hasGlob(f.pattern)) result.push(...this.sh.glob(f.pattern));
      else result.push(f.text);
    }
    return result;
  }

  /** $( … ): runs the text in a copy of the shell and returns what it printed, trailing newlines dropped. */
  capture(text: string, io: IO): string {
    const sh = this.sh;
    const saved = sh.snapshot();
    const out: Sink = { kind: "buffer", text: "" };
    sh.subshells++;
    this.frozen++;
    // bash leaves set -e behind in $( ) (inherit_errexit is off): x=$(false; echo y) gives y.
    sh.options = { ...sh.options, errexit: false };
    try {
      const parsed = parseScript(text, true);
      if (!parsed.ok) {
        this.error(io, `${sh.errName()}: ${parsed.message}`);
        sh.lastSubStatus = 2;
      } else {
        try {
          sh.lastSubStatus = this.runList(parsed.items, { input: io.input, out, err: io.err });
        } catch (e) {
          if (e instanceof ExitSignal) sh.lastSubStatus = e.status;
          else throw e;
        }
      }
    } finally {
      sh.subshells--;
      this.frozen--;
      const status = sh.lastSubStatus;
      sh.restore(saved);
      sh.lastSubStatus = status;
      if (status !== null) sh.status = status;
    }
    return out.kind === "buffer" ? out.text.replace(/\n+$/, "") : "";
  }

  /** The text inside $(( )) with its $ expansions done, as bash does before it works the arithmetic out. */
  expandArithText(expr: string, io: IO): string {
    if (!/[$`]/.test(expr)) return expr;
    let s = "";
    const parsed = parseScript(`: "${expr.replace(/"/g, '\\"')}"`);
    if (!parsed.ok || parsed.items[0]?.pipeline[0]?.kind !== "simple") return expr;
    const word = (parsed.items[0].pipeline[0] as Simple).words[1];
    if (!word) return expr;
    for (const p of word.parts) s += this.partText(p, io, true).join(" ");
    return s;
  }

  arith(expr: string, io: IO): number {
    const sh = this.sh;
    void io;
    try {
      return evalArith(expr, { get: (n) => this.param(n), set: (n, v) => sh.setVar(n, v) });
    } catch (e) {
      if (e instanceof ArithError) throw new AbortLine(`${sh.errName()}: ${e.message}`);
      throw e;
    }
  }
}

/** Splits text at IFS characters as bash does: runs of IFS blanks are one break, each other IFS character is one. */
function splitIFS(text: string, ifs: string): (string | null)[] {
  if (!ifs) return [text];
  const blanks = [...ifs].filter((c) => /\s/.test(c));
  const others = [...ifs].filter((c) => !/\s/.test(c));
  const out: (string | null)[] = [];
  let piece = "";
  let i = 0;
  // Leading blanks break the field before (the word's text so far) from what follows.
  if (blanks.includes(text[0] ?? "")) {
    out.push(null);
    while (i < text.length && blanks.includes(text[i]!)) i++;
  }
  let have = false;
  for (; i < text.length; i++) {
    const c = text[i]!;
    if (blanks.includes(c) || others.includes(c)) {
      out.push(piece);
      piece = "";
      have = false;
      // One break: this character, the blanks after it, and (after blanks) one other IFS character with its blanks.
      let j = i + 1;
      if (blanks.includes(c)) {
        while (j < text.length && blanks.includes(text[j]!)) j++;
        if (others.includes(text[j] ?? "")) j++;
      }
      while (j < text.length && blanks.includes(text[j]!)) j++;
      i = j - 1;
      if (j >= text.length) out.push(null);
      continue;
    }
    piece += c;
    have = true;
  }
  if (have || (!out.length && piece)) out.push(piece);
  // Two pieces in a row are separate fields; a null is a break with no text.
  const result: (string | null)[] = [];
  for (const p of out) {
    if (p === null) {
      if (result.at(-1) !== null) result.push(null);
      continue;
    }
    if (result.length && result.at(-1) !== null) result.push(null);
    result.push(p);
  }
  return result;
}

/** Brace expansion on a word's unquoted text: {a,b} and {1..5}, {01..03}, {a..e}, {1..10..3}; others stay as typed. */
function braces(word: Word): Word[] {
  for (const [k, p] of word.parts.entries()) {
    if (p.kind !== "text" || p.quoted) continue;
    const found = findBrace(p.text);
    if (!found) continue;
    const [open, close, items] = found;
    return items.flatMap((item) =>
      braces({
        raw: word.raw,
        parts: [...word.parts.slice(0, k), { kind: "text", text: p.text.slice(0, open) + item + p.text.slice(close + 1), quoted: false }, ...word.parts.slice(k + 1)],
      }),
    );
  }
  return [word];
}

function findBrace(text: string): [number, number, string[]] | null {
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== "{" || (i > 0 && text[i - 1] === "$")) continue;
    let depth = 0;
    const commas: number[] = [];
    for (let j = i; j < text.length; j++) {
      const c = text[j];
      if (c === "{") depth++;
      else if (c === "}") {
        depth--;
        if (depth === 0) {
          const inner = text.slice(i + 1, j);
          if (commas.length) {
            const items: string[] = [];
            let last = i + 1;
            for (const at of commas) {
              items.push(text.slice(last, at));
              last = at + 1;
            }
            items.push(text.slice(last, j));
            return [i, j, items];
          }
          const seq = sequence(inner);
          if (seq) return [i, j, seq];
          break;
        }
      } else if (c === "," && depth === 1) commas.push(j);
    }
  }
  return null;
}

function sequence(inner: string): string[] | null {
  const num = /^(-?\d+)\.\.(-?\d+)(?:\.\.(-?\d+))?$/.exec(inner);
  if (num) {
    const [a, b] = [Number(num[1]), Number(num[2])];
    const step = Math.abs(Number(num[3] ?? 1)) || 1;
    const width = /^-?0\d/.test(num[1]!) || /^-?0\d/.test(num[2]!) ? Math.max(num[1]!.length, num[2]!.length) : 0;
    const out: string[] = [];
    for (let v = a; a <= b ? v <= b : v >= b; v += a <= b ? step : -step) out.push(width ? String(Math.abs(v)).padStart(width - (v < 0 ? 1 : 0), "0").replace(/^/, v < 0 ? "-" : "") : String(v));
    return out.length > 100000 ? null : out;
  }
  const ch = /^([A-Za-z])\.\.([A-Za-z])$/.exec(inner);
  if (ch) {
    const [a, b] = [ch[1]!.charCodeAt(0), ch[2]!.charCodeAt(0)];
    const out: string[] = [];
    for (let v = a; a <= b ? v <= b : v >= b; v += a <= b ? 1 : -1) out.push(String.fromCharCode(v));
    return out;
  }
  return null;
}

/** ${x#pat} ${x##pat} ${x%pat} ${x%%pat}: the shortest or longest match at the start or end taken off. */
function trimPattern(s: string, pattern: string, op: "#" | "##" | "%" | "%%"): string {
  const re = patternRegex(pattern, { pathname: false });
  const fits = (t: string) => re.test(t);
  if (op === "#" || op === "##") {
    const lengths = [...Array(s.length + 1).keys()];
    for (const n of op === "#" ? lengths : lengths.reverse()) if (fits(s.slice(0, n))) return s.slice(n);
    return s;
  }
  const starts = [...Array(s.length + 1).keys()];
  for (const n of op === "%" ? starts.reverse() : starts) if (fits(s.slice(n))) return s.slice(0, n);
  return s;
}

/** How set -x shows a word: as typed when plain, in single quotes when it holds blanks or specials. */
function quoteTrace(w: string): string {
  if (w === "") return "''";
  if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(w)) return w;
  return `'${w.replace(/'/g, "'\\''")}'`;
}

/** In [[ ]], the word after == != or = is a pattern, and the one after =~ a regular expression. */
function isPatternSide(words: Word[], k: number): boolean {
  const op = words[k - 1]?.raw;
  return op === "==" || op === "=" || op === "!=";
}

const UNSUPPORTED: Record<string, string> = {
  "case … esac": "This practice shell's bash has no case … esac: if, elif and else do the same job here.",
  select: "This practice shell's bash has no select menus: it can't wait for a choice typed at the terminal.",
};

// ---- test, [ and [[ ---------------------------------------------------------------------------------------------

const UNARY = new Set(["-e", "-f", "-d", "-r", "-w", "-x", "-s", "-L", "-h", "-z", "-n", "-a", "-p", "-S", "-b", "-c", "-g", "-u", "-k", "-O", "-G", "-t", "-v"]);
const BINARY_OPS = new Set(["=", "==", "!=", "<", ">", "-eq", "-ne", "-lt", "-le", "-gt", "-ge", "-nt", "-ot", "-ef"]);

function fileTest(sh: Shell, op: string, path: string): boolean {
  const who = sh.who();
  const found = sh.fs.lookup(sh.resolve(path), who, op !== "-L" && op !== "-h");
  if (!found.ok) return false;
  const n = found.node;
  switch (op) {
    case "-e":
    case "-a":
      return true;
    case "-f":
      return n.kind === "file";
    case "-d":
      return n.kind === "dir";
    case "-L":
    case "-h":
      return n.kind === "link";
    case "-r":
      return sh.fs.can(n, who, "read");
    case "-w":
      return sh.fs.can(n, who, "write");
    case "-x":
      return sh.fs.can(n, who, "exec");
    case "-s":
      return n.kind === "dir" ? true : (n.content ?? "").length > 0;
  }
  return false;
}

/** test and [: returns true/false, or an error message (without bash's prefix) for status 2. */
export function singleBracket(sh: Shell, name: "test" | "[", args: string[]): boolean | string {
  if (name === "[") {
    if (args.at(-1) !== "]") return "[: missing `]'";
    args = args.slice(0, -1);
  }
  const p = name;
  const integer = (s: string): number | string => (/^\s*-?\d+\s*$/.test(s) ? Number(s) : `${p}: ${s}: integer expression expected`);
  const binary = (a: string, op: string, b: string): boolean | string => {
    switch (op) {
      case "=":
      case "==":
        return a === b;
      case "!=":
        return a !== b;
      case "<":
        return a < b;
      case ">":
        return a > b;
    }
    const x = integer(a);
    if (typeof x === "string") return x;
    const y = integer(b);
    if (typeof y === "string") return y;
    return { "-eq": x === y, "-ne": x !== y, "-lt": x < y, "-le": x <= y, "-gt": x > y, "-ge": x >= y }[op] ?? false;
  };
  const unary = (op: string, a: string): boolean | string => {
    if (op === "-z") return a === "";
    if (op === "-n") return a !== "";
    if (op === "-v") return sh.env.has(a);
    if (op === "-t") return false;
    return fileTest(sh, op, a);
  };
  const three = (a: string, b: string, c: string): boolean | string => {
    if (BINARY_OPS.has(b)) return binary(a, b, c);
    if (a === "!") {
      const r = two(b, c);
      return typeof r === "string" ? r : !r;
    }
    if (a === "(" && c === ")") return b !== "";
    if (b === "-a" || b === "-o") return b === "-a" ? a !== "" && c !== "" : a !== "" || c !== "";
    return `${p}: ${b}: binary operator expected`;
  };
  const two = (a: string, b: string): boolean | string => {
    if (a === "!") return b === "";
    if (UNARY.has(a)) return unary(a, b);
    return `${p}: ${a}: unary operator expected`;
  };
  switch (args.length) {
    case 0:
      return false;
    case 1:
      return args[0] !== "";
    case 2:
      return two(args[0]!, args[1]!);
    case 3:
      return three(args[0]!, args[1]!, args[2]!);
    case 4:
      if (args[0] === "!") {
        const r = three(args[1]!, args[2]!, args[3]!);
        return typeof r === "string" ? r : !r;
      }
  }
  // Longer: -a and -o join terms, ! negates, ( ) groups.
  let k = 0;
  const or = (): boolean | string => {
    let v = and();
    while (args[k] === "-o") {
      k++;
      const r = and();
      if (typeof v === "string") return v;
      if (typeof r === "string") return r;
      v = v || r;
    }
    return v;
  };
  const and = (): boolean | string => {
    let v = not();
    while (args[k] === "-a") {
      k++;
      const r = not();
      if (typeof v === "string") return v;
      if (typeof r === "string") return r;
      v = v && r;
    }
    return v;
  };
  const not = (): boolean | string => {
    if (args[k] === "!") {
      k++;
      const r = not();
      return typeof r === "string" ? r : !r;
    }
    if (args[k] === "(") {
      k++;
      const r = or();
      if (args[k] !== ")") return `${p}: \`)' expected`;
      k++;
      return r;
    }
    if (UNARY.has(args[k]!) && k + 1 < args.length) {
      const op = args[k]!;
      const a = args[k + 1]!;
      k += 2;
      return unary(op, a);
    }
    if (BINARY_OPS.has(args[k + 1] ?? "")) {
      const r = binary(args[k]!, args[k + 1]!, args[k + 2] ?? "");
      k += 3;
      return r;
    }
    return args[k++] !== "";
  };
  const r = or();
  if (typeof r === "string") return r;
  if (k < args.length) return `${p}: too many arguments`;
  return r;
}

/** [[ ]]: words already expanded (never split), patterns on the right of == and !=, && || ! ( ) between tests. */
function doubleBracket(sh: Shell, words: { text: string; pattern: string | null }[]): boolean | string {
  let k = 0;
  const arith = (s: string): number => {
    try {
      return evalArith(s, { get: (n) => sh.env.get(n), set: (n, v) => sh.setVar(n, v) });
    } catch {
      return 0;
    }
  };
  const or = (): boolean | string => {
    let v = and();
    while (words[k]?.text === "||") {
      k++;
      const r = and();
      if (typeof v === "string" || typeof r === "string") return typeof v === "string" ? v : r;
      v = v || r;
    }
    return v;
  };
  const and = (): boolean | string => {
    let v = not();
    while (words[k]?.text === "&&") {
      k++;
      const r = not();
      if (typeof v === "string" || typeof r === "string") return typeof v === "string" ? v : r;
      v = v && r;
    }
    return v;
  };
  const not = (): boolean | string => {
    const w = words[k];
    if (!w) return "syntax error in conditional expression";
    if (w.text === "!") {
      k++;
      const r = not();
      return typeof r === "string" ? r : !r;
    }
    if (w.text === "(") {
      k++;
      const r = or();
      if (words[k]?.text !== ")") return "syntax error in conditional expression";
      k++;
      return r;
    }
    const op = words[k + 1]?.text;
    if (op && (BINARY_OPS.has(op) || op === "=~") && words[k + 2]) {
      const a = w.text;
      const right = words[k + 2]!;
      k += 3;
      switch (op) {
        case "=":
        case "==":
          return fnmatch(right.pattern ?? escapeGlob(right.text), a, { period: false, pathname: false });
        case "!=":
          return !fnmatch(right.pattern ?? escapeGlob(right.text), a, { period: false, pathname: false });
        case "=~":
          try {
            return new RegExp(right.text).test(a);
          } catch {
            return false;
          }
        case "<":
          return a < right.text;
        case ">":
          return a > right.text;
      }
      const [x, y] = [arith(a), arith(right.text)];
      return { "-eq": x === y, "-ne": x !== y, "-lt": x < y, "-le": x <= y, "-gt": x > y, "-ge": x >= y }[op] ?? false;
    }
    if (UNARY.has(w.text) && words[k + 1]) {
      const a = words[k + 1]!.text;
      k += 2;
      if (w.text === "-z") return a === "";
      if (w.text === "-n") return a !== "";
      if (w.text === "-v") return sh.env.has(a);
      return fileTest(sh, w.text, a);
    }
    k++;
    return w.text !== "";
  };
  const r = or();
  if (typeof r === "string") return r;
  if (k < words.length) return `syntax error in conditional expression`;
  return r;
}

export { unescape };
