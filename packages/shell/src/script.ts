/**
 * Shell scripts, run the simple way: line by line in a child shell, comments and blank lines skipped, `set -e` honoured.
 * if, loops, functions and variables arrive with the Bash scripting lesson; a script that needs them stops with a note.
 */
import type { CommandContext } from "./commands/types";
import type { Shell } from "./shell";

const KEYWORDS = new Set(["if", "then", "else", "elif", "fi", "for", "while", "until", "do", "done", "case", "esac", "function", "select", "{", "}", "[[", "[", "test", "read", "local", "export", "source", "."]);
const LATER = "This practice shell runs scripts line by line for now; if, loops, functions and variables arrive in the Bash scripting lesson.";

/** Sends a child shell's output to the command that started it. */
const toCtx = (ctx: CommandContext) => (stream: "out" | "err" | "note" | "match", text: string) => (stream === "out" ? ctx.out(text) : stream === "match" ? ctx.mark(text) : stream === "err" ? ctx.err(text) : ctx.note(text));

/** Runs lines as a script would; returns the exit status. */
export function runLines(sh: Shell, lines: string[], name: string, ctx: CommandContext, dash: boolean, numbered = true): number {
  return sh.inChild({ kind: dash ? "dash" : "script", name, line: 0 }, ctx.tty, (setLine) => {
    let errexit = false;
    let status = 0;
    for (const [i, raw] of lines.entries()) {
      setLine(numbered ? i + 1 : 1);
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const words = line.split(/\s+/);
      if (words[0] === "set") {
        for (const w of words.slice(1)) {
          if (/^-\w*e/.test(w) || w === "errexit") errexit = true;
          if (/^\+\w*e/.test(w)) errexit = false;
        }
        status = 0;
        continue;
      }
      if (words[0] === "exit") return /^\d+$/.test(words[1] ?? "") ? Number(words[1]) : status;
      if (KEYWORDS.has(words[0]!) || /^[A-Za-z_]\w*=/.test(words[0]!) || /^\w[\w-]*\s*\(\)/.test(line)) {
        ctx.note(LATER);
        return 1;
      }
      status = sh.runLine(line, toCtx(ctx));
      if (errexit && status !== 0) return status;
    }
    return status;
  });
}

/** Runs the script at `abs`, started as `shown` (./s.sh, bash s.sh); dash for #!/bin/sh. */
export function runScript(sh: Shell, shown: string, abs: string, _args: string[], ctx: CommandContext, dash: boolean): number {
  const read = sh.fs.read(sh.resolve(abs), sh.who());
  if (!read.ok) {
    ctx.err(`${dash ? "sh" : "bash"}: ${shown}: ${read.error.code === "ENOENT" ? "No such file or directory" : "Permission denied"}\n`);
    return read.error.code === "ENOENT" ? 127 : 126;
  }
  return runLines(sh, read.content.split("\n"), shown, ctx, dash);
}
