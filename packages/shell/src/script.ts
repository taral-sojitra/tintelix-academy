/**
 * Shell scripts and `bash -c`, run through the interpreter in a child shell: only exported variables, the script's
 * own arguments, errors named by the script and the line. Like bash, a script is read one complete command at a
 * time, so the lines before a syntax error run, and the error stops the script with bash's two lines.
 */
import type { CommandContext } from "./commands/types";
import { AbortLine, ExitSignal, type IO } from "./interp";
import { parseScript } from "./parse";
import type { Shell } from "./shell";

/** The sinks a child shell writes to: the command that started it. */
export const ioOf = (ctx: CommandContext): IO => ({
  input: ctx.input ?? (ctx.stdin === null ? null : { text: ctx.stdin, pos: 0, file: !!ctx.stdinFile }),
  out: { kind: "ctx", ctx, stream: "out" },
  err: { kind: "ctx", ctx, stream: "err" },
});

export interface RunOptions {
  errexit?: boolean;
  xtrace?: boolean;
  nounset?: boolean;
}

/**
 * Runs `text` as a script (`script`), a `bash -c` line (`c`) or sh (`dash`) would; returns the exit status. `name`
 * is what errors start with: the script as started, or the shell's own name for -c.
 */
export function runText(sh: Shell, text: string, name: string, args: string[], ctx: CommandContext, kind: "script" | "dash" | "c", options: RunOptions = {}): number {
  const io = ioOf(ctx);
  return sh.child({ kind, name }, args, ctx.tty, () => {
    Object.assign(sh.options, options);
    const lines = text.split("\n");
    if (lines.at(-1) === "") lines.pop();
    let status = 0;
    let start = 0;
    while (start < lines.length) {
      // Read lines until they make a whole command (or the file ends part-way through one).
      let end = start + 1;
      let parsed = parseScript(lines.slice(start, end).join("\n"));
      while (!parsed.ok && parsed.incomplete && end < lines.length) {
        end++;
        parsed = parseScript(lines.slice(start, end).join("\n"));
      }
      if (!parsed.ok && parsed.incomplete) parsed = parseScript(`${lines.slice(start, end).join("\n")}\n`, true);
      if (!parsed.ok) {
        const line = start + parsed.line;
        const where = kind === "c" ? `${name}: -c: line ${line}` : kind === "dash" ? `${name}: ${line}` : `${name}: line ${line}`;
        if (kind === "dash") ctx.err(`${where}: Syntax error: ${parsed.message.includes("end of file") ? "end of file unexpected" : `"${/`(.*)'/.exec(parsed.message)?.[1] ?? ""}" unexpected`}\n`);
        else {
          ctx.err(`${where}: ${parsed.message}\n`);
          if (parsed.text !== undefined) ctx.err(`${where}: \`${parsed.text}'\n`);
        }
        return 2;
      }
      for (const w of parsed.warnings ?? []) ctx.err(`${kind === "c" ? `${name}: -c` : name}: line ${end}: ${w}\n`);
      sh.setBase(start + 1);
      try {
        status = sh.runItems(parsed.items, io);
      } catch (e) {
        if (e instanceof ExitSignal) return e.status;
        if (e instanceof AbortLine) return e.status;
        throw e;
      }
      start = end;
    }
    return status;
  });
}

/** Runs lines as a script would (cron's jobs, bash -c); returns the exit status. */
export function runLines(sh: Shell, lines: string[], name: string, ctx: CommandContext, dash: boolean, numbered = true): number {
  return runText(sh, lines.join("\n"), name, [], ctx, dash ? "dash" : numbered ? "script" : "c");
}

/** Runs the script at `abs`, started as `shown` (./s.sh, bash s.sh); dash for #!/bin/sh. */
export function runScript(sh: Shell, shown: string, abs: string, args: string[], ctx: CommandContext, dash: boolean, options: RunOptions = {}): number {
  const read = sh.fs.read(sh.resolve(abs), sh.who());
  if (!read.ok) {
    ctx.err(`${dash ? "sh" : "bash"}: ${shown}: ${read.error.code === "ENOENT" ? "No such file or directory" : "Permission denied"}\n`);
    return read.error.code === "ENOENT" ? 127 : 126;
  }
  return runText(sh, read.content, shown, args, ctx, dash ? "dash" : "script", options);
}
