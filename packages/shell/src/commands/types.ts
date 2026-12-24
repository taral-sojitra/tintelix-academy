import type { OptionSpec } from "../args";
import type { Input, IO } from "../interp";
import type { Shell } from "../shell";

/** What a running command can reach: the shell, its input, and its three ways to speak. */
export interface CommandContext {
  shell: Shell;
  /** The input piped or redirected in; null when it would be the keyboard. */
  stdin: string | null;
  /** The input was redirected from a file with <, not piped: wc sizes its columns from the file then. */
  stdinFile?: boolean;
  /** The input as a cursor, for read, which takes one line and leaves the rest for the next command. */
  input?: Input | null;
  /** Where this command's output and errors go, for builtins that run more shell code (source, eval). */
  io?: IO;
  /** This command's PID, and the commands of its pipeline with theirs (ps lists them). */
  pid?: number;
  pipeline?: { pid: number; argv: string[] }[];
  out(text: string): void;
  err(text: string): void;
  /** An explanation for the learner: shown muted in the terminal, never piped, redirected or checked. */
  note(text: string): void;
  /** Whether the output goes to the terminal (not a pipe or a file): ls lays out columns only then. */
  tty: boolean;
  /** Writes to standard output like out, but marked as a match when it reaches the terminal (grep --color=auto). */
  mark(text: string): void;
  /** Opens a pager on the terminal (less): the terminal pages through the text when the line ends. */
  page(name: string, text: string): void;
}

export interface Command {
  name: string;
  /** One line on what it does, for help and the breakdown card. */
  summary: string;
  spec: OptionSpec;
  /** Part of bash itself (cd, echo, pwd, help), not a program in /usr/bin. */
  builtin?: boolean;
  /** The rest of the line after its options is another command (sudo): the breakdown labels that one with its own spec. */
  wraps?: true;
  /** For a builtin that is also a program in /usr/bin (kill): the program, which sudo and paths run. */
  program?: Command;
  /** Takes its words as they are, with no option parsing (test, [, which read their own). */
  raw?: true;
  /** A builtin's usage line, which bash prints after an invalid option. */
  usage?: string;
  /** How the program words a bad option, when it isn't GNU's "invalid option" with "Try --help" (curl's, ssh's). */
  optionError?(message: string): { text: string; status: number };
  /**
   * GNU's older ways to write options that its getopt can't read (tail +2 file): the words rewritten into the modern
   * form before parsing, and what the old word means for the breakdown card. Null when the words aren't in that form.
   */
  obsolete?(words: string[]): { words: string[]; note: string } | null;
  /** `values` holds the options that take a value, by letter: head -n 5 gives n → "5". */
  run(ctx: CommandContext, flags: Set<string>, operands: string[], values: Map<string, string>): number;
}
