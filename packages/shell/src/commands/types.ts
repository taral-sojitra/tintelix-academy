import type { OptionSpec } from "../args";
import type { Shell } from "../shell";

/** What a running command can reach: the shell, its input, and its three ways to speak. */
export interface CommandContext {
  shell: Shell;
  /** The input piped or redirected in; null when it would be the keyboard. */
  stdin: string | null;
  out(text: string): void;
  err(text: string): void;
  /** An explanation for the learner: shown muted in the terminal, never piped, redirected or checked. */
  note(text: string): void;
  /** Whether the output goes to the terminal (not a pipe or a file): ls lays out columns only then. */
  tty: boolean;
}

export interface Command {
  name: string;
  /** One line on what it does, for help and the breakdown card. */
  summary: string;
  spec: OptionSpec;
  /** Part of bash itself (cd, echo, pwd, help), not a program in /usr/bin. */
  builtin?: boolean;
  /** A builtin's usage line, which bash prints after an invalid option. */
  usage?: string;
  run(ctx: CommandContext, flags: Set<string>, operands: string[]): number;
}
