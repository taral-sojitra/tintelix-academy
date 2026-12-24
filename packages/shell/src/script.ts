/**
 * Shell scripts and `bash -c`, run through the interpreter in a child shell: only exported variables, the script's
 * own arguments, errors named by the script and the line, `set -e` honoured. The script's output goes to the
 * command that started it.
 */
import type { CommandContext } from "./commands/types";
import { AbortLine, ExitSignal, type IO } from "./interp";
import { parseScript } from "./parse";
import type { Shell } from "./shell";

/** The sinks a child shell writes to: the command that started it. */
export const ioOf = (ctx: CommandContext): IO => ({ input: ctx.input ?? (ctx.stdin === null ? null : { text: ctx.stdin, pos: 0, file: !!ctx.stdinFile }), out: { kind: "ctx", ctx, stream: "out" }, err: { kind: "ctx", ctx, stream: "err" } });

/** Runs `text` as a script or `bash -c` line would; returns the exit status. */
export function runText(sh: Shell, text: string, name: string, args: string[], ctx: CommandContext, kind: "script" | "dash" | "c"): number {
  const io = ioOf(ctx);
  return sh.child({ kind, name }, args, ctx.tty, () => {
    const parsed = parseScript(text, true);
    if (!parsed.ok) {
      sh.setLine(parsed.line);
      ctx.err(`${sh.errName()}: ${parsed.message}\n`);
      return 2;
    }
    try {
      return sh.runItems(parsed.items, io);
    } catch (e) {
      if (e instanceof ExitSignal) return e.status;
      if (e instanceof AbortLine) return e.status;
      throw e;
    }
  });
}

/** Runs lines as a script would (cron's jobs, bash -c); returns the exit status. */
export function runLines(sh: Shell, lines: string[], name: string, ctx: CommandContext, dash: boolean, numbered = true): number {
  return runText(sh, lines.join("\n"), name, [], ctx, dash ? "dash" : numbered ? "script" : "c");
}

/** Runs the script at `abs`, started as `shown` (./s.sh, bash s.sh); dash for #!/bin/sh. */
export function runScript(sh: Shell, shown: string, abs: string, args: string[], ctx: CommandContext, dash: boolean): number {
  const read = sh.fs.read(sh.resolve(abs), sh.who());
  if (!read.ok) {
    ctx.err(`${dash ? "sh" : "bash"}: ${shown}: ${read.error.code === "ENOENT" ? "No such file or directory" : "Permission denied"}\n`);
    return read.error.code === "ENOENT" ? 127 : 126;
  }
  return runText(sh, read.content, shown, args, ctx, dash ? "dash" : "script");
}
