import { ExitSignal } from "../interp";
import { pathNote } from "../args";
import type { FsError } from "../fs";
import type { Command, CommandContext } from "./types";

/** The words the C library uses for each error, as every tool prints them. */
export const ERROR_TEXT: Record<FsError["code"], string> = {
  ENOENT: "No such file or directory",
  ENOTDIR: "Not a directory",
  EACCES: "Permission denied",
  EISDIR: "Is a directory",
  EEXIST: "File exists",
  ENOTEMPTY: "Directory not empty",
  EPERM: "Operation not permitted",
  EINVAL: "Invalid argument",
};

/** Prints `{prefix}: {path}: {error}` as a tool would, and, when a permission check said no, a note saying why. */
export function report(ctx: CommandContext, prefix: string, shown: string, error: FsError): void {
  ctx.err(`${prefix}: ${shown}: ${ERROR_TEXT[error.code]}\n`);
  if (error.denial) ctx.note(ctx.shell.explain(error.denial));
}

/** Prints `{start}{error}` as a tool would, and the note saying why when a permission check said no. */
export function sayError(ctx: CommandContext, start: string, error: FsError): void {
  ctx.err(`${start}${ERROR_TEXT[error.code]}\n`);
  if (error.denial) ctx.note(ctx.shell.explain(error.denial));
}

/** cd's refusal: bash's `cd: X: why` with the note, or dash's `cd: can't cd to X`. */
function cdReport(ctx: CommandContext, arg: string, error: FsError): void {
  if (ctx.shell.dash()) ctx.err(`${ctx.shell.errName()}: cd: can't cd to ${arg}\n`);
  else report(ctx, `${ctx.shell.errName()}: cd`, arg, error);
}

/** GNU's message when a command is given nothing to work on: exit 1. */
export function missing(ctx: CommandContext, name: string, what = "missing operand"): number {
  ctx.err(`${name}: ${what}\nTry '${name} --help' for more information.\n`);
  return 1;
}

const exit: Command = {
  name: "exit",
  summary: "leaves the shell you're in: a root shell from sudo -i goes back to you",
  builtin: true,
  usage: "exit [n]",
  spec: { permute: false, operand: { label: "status" } },
  run(ctx, _flags, operands) {
    const sh = ctx.shell;
    if (!sh.interactive()) {
      const n = operands[0] === undefined ? sh.status : Number(operands[0]);
      throw new ExitSignal(Number.isInteger(n) ? ((n % 256) + 256) % 256 : 2);
    }
    const n = operands[0] === undefined ? sh.status : Number(operands[0]);
    const status = Number.isInteger(n) ? ((n % 256) + 256) % 256 : 2;
    const left = sh.leaveShell();
    if (!left) {
      // The first shell of an ssh login: logging out closes the connection, and the laptop takes the line back.
      if (sh.sshSession) {
        ctx.err("logout\n");
        sh.closed = status;
        return status;
      }
      ctx.note("exit would close this terminal and log you out; the practice terminal stays open.");
      return 0;
    }
    if (left.login) ctx.err("logout\n");
    return 0;
  },
};

const logout: Command = {
  name: "logout",
  summary: "leaves a login shell: an ssh session, or the root shell sudo -i opened",
  builtin: true,
  usage: "logout [n]",
  spec: { permute: false, operand: { label: "status" } },
  run(ctx, flags, operands, values) {
    const sh = ctx.shell;
    const login = sh.sessions.length ? sh.sessions.at(-1)!.login : true;
    if (!sh.interactive() || !login) {
      ctx.err(`${sh.errName()}: logout: not login shell: use \`exit'\n`);
      return 1;
    }
    return exit.run(ctx, flags, operands, values);
  },
};

const pwd: Command = {
  name: "pwd",
  summary: "prints the folder you're in",
  builtin: true,
  usage: "pwd [-LP]",
  spec: { flags: { L: "the path as you reached it, links and all (the default)", P: "the real path, with every link followed" }, permute: false },
  run(ctx, flags) {
    const sh = ctx.shell;
    const real = flags.has("P") ? sh.fs.lookup(sh.cwd, sh.who()) : null;
    ctx.out(`${real?.ok ? real.real : sh.cwd}\n`);
    return 0;
  },
};

const cd: Command = {
  name: "cd",
  summary: "changes the folder you're in",
  builtin: true,
  usage: "cd [-L|[-P [-e]] [-@]] [dir]",
  spec: {
    flags: { L: "keep links in the path (the default)", P: "follow every link to the real folder" },
    permute: false,
    operand: { label: "folder", note: (w, c) => (w === "-" ? "the folder you were in before" : pathNote(w, c)) },
  },
  run(ctx, flags, operands) {
    const sh = ctx.shell;
    if (operands.length > 1) {
      ctx.err(`${ctx.shell.errName()}: cd: too many arguments\n`);
      return 1;
    }
    let arg = operands[0] ?? sh.env.get("HOME") ?? sh.home();
    const back = arg === "-";
    if (back) {
      const old = sh.env.get("OLDPWD");
      if (!old) {
        ctx.err(`${ctx.shell.errName()}: cd: OLDPWD not set\n`);
        return 1;
      }
      arg = old;
    }
    // bash's logical cd: .. drops the last name, but only after checking the path before it is a folder.
    const who = sh.who();
    const logical = arg.startsWith("/") ? [] : sh.cwd.split("/").filter(Boolean);
    for (const s of arg.split("/")) {
      if (!s || s === ".") continue;
      if (s !== "..") {
        logical.push(s);
        continue;
      }
      const before = sh.fs.lookup(`/${logical.join("/")}`, who);
      if (!before.ok || before.node.kind !== "dir") {
        cdReport(ctx, arg, before.ok ? { code: "ENOTDIR", path: arg } : before.error);
        return 1;
      }
      logical.pop();
    }
    const target = `/${logical.join("/")}`;
    const found = sh.fs.lookup(flags.has("P") ? sh.resolve(arg) : target, who);
    if (!found.ok) {
      cdReport(ctx, arg, found.error);
      return 1;
    }
    if (found.node.kind !== "dir") {
      if (ctx.shell.dash()) ctx.err(`${ctx.shell.errName()}: cd: can't cd to ${arg}\n`);
      else ctx.err(`${ctx.shell.errName()}: cd: ${arg}: Not a directory\n`);
      return 1;
    }
    if (!sh.fs.can(found.node, who, "exec")) {
      cdReport(ctx, arg, { code: "EACCES", path: target, denial: { path: found.real, need: "search", node: found.node } });
      return 1;
    }
    sh.env.set("OLDPWD", sh.cwd);
    sh.cwd = flags.has("P") ? found.real : target;
    sh.env.set("PWD", sh.cwd);
    if (back) ctx.out(`${sh.cwd}\n`);
    return 0;
  },
};

const echo: Command = {
  name: "echo",
  summary: "prints its words",
  builtin: true,
  spec: { flags: { n: "no newline at the end", e: "read backslash escapes: \\n a new line, \\t a tab", E: "leave backslashes as they are (the default)" }, permute: false, literalUnknown: true, operand: { label: "text", note: () => "printed as it is" } },
  run(ctx, flags, operands) {
    const text = operands.join(" ");
    if (flags.has("e") && !flags.has("E")) {
      const stop = text.indexOf("\\c");
      const shown = echoEscapes(stop < 0 ? text : text.slice(0, stop));
      ctx.out(shown + (flags.has("n") || stop >= 0 ? "" : "\n"));
      return 0;
    }
    ctx.out(text + (flags.has("n") ? "" : "\n"));
    return 0;
  },
};

/** echo -e's escapes: \n \t \\ \a \b \e \f \r \v, \0nnn in octal and \xHH in hex. */
function echoEscapes(s: string): string {
  const simple: Record<string, string> = { n: "\n", t: "\t", r: "\r", a: "\x07", b: "\b", f: "\f", v: "\v", e: "\x1b", E: "\x1b", "\\": "\\" };
  return s.replace(/\\(0[0-7]{0,3}|x[0-9a-fA-F]{1,2}|.)/g, (all, d: string) => {
    if (d in simple) return simple[d]!;
    if (d.startsWith("0")) return String.fromCharCode(parseInt(d.slice(1) || "0", 8));
    if (d.startsWith("x") && d.length > 1) return String.fromCharCode(parseInt(d.slice(1), 16));
    return all;
  });
}

const cat: Command = {
  name: "cat",
  summary: "prints files, one after another",
  spec: { operand: { label: "file", note: (w, c) => (w === "-" ? "the input piped in" : pathNote(w, c)) } },
  run(ctx, _flags, operands) {
    const sh = ctx.shell;
    let status = 0;
    for (const name of operands.length ? operands : ["-"]) {
      if (name === "-") {
        ctx.out(ctx.stdin ?? "");
        continue;
      }
      const read = sh.fs.read(sh.resolve(name), sh.who());
      if (read.ok) ctx.out(read.content);
      else {
        report(ctx, "cat", name, read.error);
        status = 1;
      }
    }
    return status;
  },
};

const whoami: Command = {
  name: "whoami",
  summary: "prints the name of the user you are",
  spec: {},
  run(ctx) {
    ctx.out(`${ctx.shell.user}\n`);
    return 0;
  },
};

const hostname: Command = {
  name: "hostname",
  summary: "prints the machine's name",
  spec: { flags: { I: "print the machine's network addresses instead (not 127.0.0.1)" } },
  run(ctx, flags) {
    // hostname -I lists every address but loopback, each followed by a space.
    if (flags.has("I")) ctx.out(`${ctx.shell.machine === "laptop" ? "192.168.1.23" : "10.0.1.25"} \n`);
    else ctx.out(`${ctx.shell.host}\n`);
    return 0;
  },
};

const which: Command = {
  name: "which",
  summary: "shows which program a command runs",
  spec: { flags: { a: "every match in PATH, not just the first" }, operand: { label: "command", note: () => "the command to look for in the folders of your PATH" } },
  run(ctx, flags, operands) {
    let status = operands.length ? 0 : 1;
    for (const name of operands) {
      const found = ctx.shell.findPrograms(name);
      if (!found.length) status = 1;
      for (const p of flags.has("a") ? found : found.slice(0, 1)) ctx.out(`${p}\n`);
    }
    return status;
  },
};

const help: Command = {
  name: "help",
  summary: "lists the commands this practice shell has",
  builtin: true,
  spec: {},
  run(ctx) {
    const names = ctx.shell.commandNames();
    ctx.out(`This practice shell has these commands:\n${names.map((n) => `${n.padEnd(10)}${ctx.shell.command(n)!.summary}`).join("\n")}\n`);
    return 0;
  },
};

const clear: Command = {
  name: "clear",
  summary: "clears the terminal",
  spec: {},
  run(ctx) {
    ctx.shell.clearRequested = true;
    return 0;
  },
};

export const BASIC: Command[] = [pwd, cd, echo, cat, whoami, hostname, which, help, clear, exit, logout];
