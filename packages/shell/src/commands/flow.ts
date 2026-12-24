/**
 * The builtins a script's flow needs: test and [, true, false and :, set, shift, local, return, break and continue,
 * and read. Their errors and statuses follow bash 5.2.
 */
import { LoopSignal, ReturnSignal, singleBracket } from "../interp";
import type { Command, CommandContext } from "./types";

const fail = (ctx: CommandContext, text: string, status = 1) => {
  ctx.err(`${ctx.shell.errName()}: ${text}\n`);
  return status;
};

function tester(name: "test" | "["): Command {
  return {
    name,
    summary: name === "test" ? "tests files, strings and numbers: test -f file, test $n -gt 3" : "tests files, strings and numbers, between [ and ]: [ -f file ]",
    builtin: true,
    raw: true,
    spec: { permute: false, operand: { label: "test", note: () => "a test: -f file, a = b, n -lt 3" } },
    run(ctx, _flags, operands) {
      const r = singleBracket(ctx.shell, name, operands);
      if (typeof r === "string") return fail(ctx, r, 2);
      return r ? 0 : 1;
    },
  };
}

const constant = (name: string, status: number, summary: string): Command => ({
  name,
  summary,
  builtin: true,
  raw: true,
  spec: { permute: false },
  run: () => status,
});

/** A bash builtin this practice shell leaves out: a note says what to do instead, never a fake error. */
const missingBuiltin = (name: string, summary: string, status: number, note: string): Command => ({
  name,
  summary,
  builtin: true,
  raw: true,
  spec: { permute: false },
  run: (ctx) => {
    ctx.note(note);
    return status;
  },
});

const MISSING = [
  missingBuiltin("trap", "runs a command when the shell gets a signal or exits", 0, "This practice shell has no trap, so a script here can't run a command when it's stopped or ends; the rest of the script runs as usual. On a real server, trap 'rm -f /tmp/work' EXIT is how a script cleans up after itself."),
  missingBuiltin("eval", "joins its words and runs them as a command", 1, "This practice shell has no eval: type the command itself, or put it in a script."),
  missingBuiltin("exec", "replaces the shell with a command", 1, "This practice shell has no exec. At a real prompt exec ls would replace your shell with ls, and the terminal would close when ls ended; run the command itself instead."),
];

const set: Command = {
  name: "set",
  summary: "turns shell options on and off (set -e, set -x) or sets $1 $2 … (set -- a b)",
  builtin: true,
  raw: true,
  usage: "set [-abefhkmnptuvxBCEHPT] [-o option-name] [--] [-] [arg ...]",
  spec: { permute: false, operand: { label: "option", note: () => "-e stops at the first failure, -x shows each command, -u stops at an unset variable" } },
  run(ctx, _flags, words) {
    const sh = ctx.shell;
    if (!words.length) {
      const names = [...sh.env.keys()].sort();
      ctx.out(names.map((n) => `${n}=${quoteSet(sh.env.get(n)!)}\n`).join(""));
      return 0;
    }
    const names: Record<string, keyof typeof sh.options> = { e: "errexit", x: "xtrace", u: "nounset" };
    const long: Record<string, keyof typeof sh.options> = { errexit: "errexit", xtrace: "xtrace", nounset: "nounset", pipefail: "pipefail" };
    for (let i = 0; i < words.length; i++) {
      const w = words[i]!;
      if (w === "--") {
        sh.positional = words.slice(i + 1);
        return 0;
      }
      if (w === "-o" || w === "+o") {
        const opt = long[words[++i] ?? ""];
        if (!opt) return fail(ctx, `set: ${words[i] ?? ""}: invalid option name`, words[i] === undefined ? 0 : 1);
        if (!setOption(ctx, opt, w === "-o")) continue;
        continue;
      }
      if (/^[-+][a-zA-Z]+$/.test(w)) {
        for (const c of w.slice(1)) {
          const opt = names[c];
          if (!opt) {
            if ("abfhkmnptvBCEHPT".includes(c)) continue;
            return fail(ctx, `set: ${w[0]}${c}: invalid option\nset: usage: ${set.usage}`, 2);
          }
          setOption(ctx, opt, w[0] === "-");
        }
        continue;
      }
      sh.positional = words.slice(i);
      return 0;
    }
    return 0;
  },
};

/** Sets an option; at the prompt, set -e would close the terminal at the first failing command, so it stays off there. */
function setOption(ctx: CommandContext, opt: "errexit" | "xtrace" | "nounset" | "pipefail", on: boolean): boolean {
  const sh = ctx.shell;
  if (opt === "errexit" && on && sh.interactive()) {
    ctx.note("set -e at the prompt would close your terminal the first time a command fails; the practice shell leaves it off here. It's meant for scripts.");
    return false;
  }
  sh.options[opt] = on;
  return true;
}

/** How `set` with no arguments shows a value: plain, or in single quotes when it holds blanks or specials. */
function quoteSet(v: string): string {
  if (/^[A-Za-z0-9_@%+=:,./-]*$/.test(v)) return v;
  return `'${v.replace(/'/g, "'\\''")}'`;
}

const shift: Command = {
  name: "shift",
  summary: "drops $1 and moves the other arguments down: $2 becomes $1",
  builtin: true,
  raw: true,
  spec: { permute: false, operand: { label: "count" } },
  run(ctx, _flags, words) {
    const sh = ctx.shell;
    const n = words[0] === undefined ? 1 : Number(words[0]);
    if (!Number.isInteger(n) || n < 0) return fail(ctx, `shift: ${words[0]}: numeric argument required`, 1);
    if (n > sh.positional.length) return 1;
    sh.positional = sh.positional.slice(n);
    return 0;
  },
};

const local: Command = {
  name: "local",
  summary: "makes a variable belong to the function it's set in",
  builtin: true,
  raw: true,
  spec: { permute: false, operand: { label: "name=value" } },
  run(ctx, _flags, words) {
    const sh = ctx.shell;
    const scope = sh.locals.at(-1);
    if (!scope) return fail(ctx, "local: can only be used in a function");
    let status = 0;
    for (const w of words) {
      const m = /^([A-Za-z_][A-Za-z0-9_]*)(?:=([\s\S]*))?$/.exec(w);
      if (!m) {
        status = fail(ctx, `local: \`${w}': not a valid identifier`);
        continue;
      }
      if (!scope.has(m[1]!)) scope.set(m[1]!, { value: sh.env.get(m[1]!), exported: sh.exported.has(m[1]!) });
      if (m[2] !== undefined) sh.setVar(m[1]!, m[2]);
      else if (!sh.env.has(m[1]!)) sh.env.set(m[1]!, "");
    }
    return status;
  },
};

const returner: Command = {
  name: "return",
  summary: "leaves a function, with a status",
  builtin: true,
  raw: true,
  spec: { permute: false, operand: { label: "status" } },
  run(ctx, _flags, words) {
    const sh = ctx.shell;
    if (!sh.funcDepth && !sh.sourcing) return fail(ctx, "return: can only `return' from a function or sourced script");
    const n = words[0] === undefined ? sh.status : Number(words[0]);
    if (!Number.isInteger(n)) {
      fail(ctx, `return: ${words[0]}: numeric argument required`);
      throw new ReturnSignal(2);
    }
    throw new ReturnSignal(((n % 256) + 256) % 256);
  },
};

function looper(kind: "break" | "continue"): Command {
  return {
    name: kind,
    summary: kind === "break" ? "leaves the loop it's in" : "skips to the loop's next round",
    builtin: true,
    raw: true,
    spec: { permute: false, operand: { label: "loops" } },
    run(ctx, _flags, words) {
      const sh = ctx.shell;
      if (!sh.loopDepth) {
        fail(ctx, `${kind}: only meaningful in a \`for', \`while', or \`until' loop`);
        return 0;
      }
      const n = words[0] === undefined ? 1 : Number(words[0]);
      if (!Number.isInteger(n) || n < 1) return fail(ctx, `${kind}: ${words[0]}: loop count out of range`);
      throw new LoopSignal(kind, Math.min(n, sh.loopDepth));
    },
  };
}

const read: Command = {
  name: "read",
  summary: "reads one line of input into variables: read -r name",
  builtin: true,
  raw: true,
  usage: "read [-ers] [-a array] [-d delim] [-i text] [-n nchars] [-N nchars] [-p prompt] [-t timeout] [-u fd] [name ...]",
  spec: { permute: false, operand: { label: "name", note: () => "a variable to fill: the last one gets the rest of the line" } },
  run(ctx, _flags, words) {
    const sh = ctx.shell;
    let raw = false;
    const names: string[] = [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i]!;
      if (w === "-r") raw = true;
      else if (w === "-p") ctx.err(words[++i] ?? "");
      else if (/^-[a-zA-Z]/.test(w)) return fail(ctx, `read: ${w}: invalid option\nread: usage: ${read.usage}`, 2);
      else names.push(w);
    }
    for (const n of names) if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(n)) return fail(ctx, `read: \`${n}': not a valid identifier`);
    const input = ctx.input;
    if (!input) {
      ctx.note("read waits for a line typed at the terminal, and this practice shell can't give it one there. Give it a line another way: read -r name <<< 'Ada', or a file with < or a pipe.");
      return 1;
    }
    if (input.pos >= input.text.length) {
      for (const n of names.length ? names : ["REPLY"]) sh.setVar(n, "");
      return 1;
    }
    let line = "";
    let ended = false;
    while (input.pos < input.text.length) {
      const c = input.text[input.pos++]!;
      if (c === "\n") {
        ended = true;
        break;
      }
      if (c === "\\" && !raw) {
        const d = input.text[input.pos++];
        if (d === "\n" || d === undefined) continue;
        line += `\\${d}`;
        continue;
      }
      line += c;
    }
    if (!names.length) {
      sh.setVar("REPLY", raw ? line : line.replace(/\\(.)/g, "$1"));
      return ended ? 0 : 1;
    }
    const fields = splitRead(line, sh.env.get("IFS") ?? " \t\n", names.length, raw);
    names.forEach((n, k) => sh.setVar(n, fields[k] ?? ""));
    return ended ? 0 : 1;
  },
};

/**
 * Splits a line for read: IFS blanks at the ends dropped, runs of blanks one break, each other IFS character one
 * break (so a,,b has an empty middle field); the last name gets the rest, as typed, less trailing IFS blanks.
 */
function splitRead(line: string, ifs: string, count: number, raw: boolean): string[] {
  const isBlank = (c: string) => ifs.includes(c) && /\s/.test(c);
  const isOther = (c: string) => ifs.includes(c) && !/\s/.test(c);
  const unq = (s: string) => (raw ? s : s.replace(/\\(.)/g, "$1"));
  let i = 0;
  while (i < line.length && isBlank(line[i]!)) i++;
  const out: string[] = [];
  while (out.length < count - 1 && i < line.length) {
    let field = "";
    while (i < line.length && !isBlank(line[i]!) && !isOther(line[i]!)) {
      if (line[i] === "\\" && !raw) {
        field += line.slice(i, i + 2);
        i += 2;
        continue;
      }
      field += line[i++];
    }
    out.push(unq(field));
    while (i < line.length && isBlank(line[i]!)) i++;
    if (i < line.length && isOther(line[i]!)) {
      i++;
      while (i < line.length && isBlank(line[i]!)) i++;
    }
  }
  if (i <= line.length && out.length < count) {
    let rest = line.slice(i);
    let end = rest.length;
    while (end > 0 && isBlank(rest[end - 1]!)) end--;
    rest = rest.slice(0, end);
    // One trailing IFS character that isn't a blank goes too, when it ends the line (a,b, gives b).
    if (rest.length && isOther(rest.at(-1)!) && ![...rest.slice(0, -1)].some(isOther)) rest = rest.slice(0, -1);
    out.push(unq(rest));
  }
  return out;
}

export const FLOW: Command[] = [tester("test"), tester("["), constant("true", 0, "does nothing, successfully"), constant("false", 1, "does nothing, unsuccessfully"), constant(":", 0, "does nothing, successfully (the same as true)"), set, shift, local, returner, looper("break"), looper("continue"), read, ...MISSING];
