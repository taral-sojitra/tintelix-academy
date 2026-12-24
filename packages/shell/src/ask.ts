/** A program's question to the learner (ssh-keygen's, ssh's yes/no), answered by the next line typed or read from input. */
import type { CommandContext } from "./commands/types";
import { AbortLine } from "./interp";

/**
 * Asks a question and hands the answer on. At the prompt the next line typed answers it, but only when the program
 * is the whole line: elsewhere at the prompt the line stops with a note, as apt's does. In a pipe or script the
 * answer is the next line of input; null when there's none.
 */
export function question(ctx: CommandContext, program: string, prompt: string, answer: (line: string | null) => number, opts: { secret?: boolean; stream?: "out" | "err" } = {}): number {
  const sh = ctx.shell;
  if (opts.stream === "err") ctx.err(prompt);
  else ctx.out(prompt);
  if (ctx.tty && sh.interactive() && ctx.stdin === null) {
    if (!sh.wholeLine || sh.funcDepth > 0) {
      if (opts.stream === "err") ctx.err("\n");
      else ctx.out("\n");
      throw new AbortLine("", 1, `${program} waits here for your answer, and the rest of the line waits with it. This practice terminal can take an answer only when ${program} is the whole line.`);
    }
    const user = sh.user;
    sh.ask("", (line) => sh.asUser(user, () => answer(line)), { secret: opts.secret });
    return 0;
  }
  const input = ctx.input;
  if (!input || input.pos >= input.text.length) return answer(null);
  const nl = input.text.indexOf("\n", input.pos);
  const line = input.text.slice(input.pos, nl < 0 ? undefined : nl);
  input.pos = nl < 0 ? input.text.length : nl + 1;
  return answer(line);
}

