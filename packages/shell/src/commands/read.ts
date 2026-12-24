import { pathNote } from "../args";
import { quoteArg as q } from "../format";
import { moreAccess } from "../machine";
import { ERROR_TEXT, sayError } from "./basic";
import type { Command, CommandContext } from "./types";

const ACCESS_LOG = "/var/log/shop/access.log";
/** A text's lines, each with its newline; a last line without one is kept as it is. */
const linesOf = (text: string) => text.match(/[^\n]*\n|[^\n]+$/g) ?? [];

/** The files head and tail read, in order: errors said as GNU says them, and a header before each when there are several. */
function inputs(ctx: CommandContext, cmd: string, operands: string[]): { texts: { name: string; text: string; real?: string }[]; status: number } {
  const sh = ctx.shell;
  const texts: { name: string; text: string; real?: string }[] = [];
  let status = 0;
  for (const name of operands.length ? operands : ["-"]) {
    if (name === "-") {
      if (ctx.stdin === null) ctx.note(`${cmd} is waiting for lines from the keyboard, which this practice shell can't type into. Give it a file, or pipe text in: cat file | ${cmd}`);
      texts.push({ name: "standard input", text: ctx.stdin ?? "" });
      continue;
    }
    const found = sh.fs.lookup(sh.resolve(name), sh.who());
    const read = sh.fs.read(sh.resolve(name), sh.who());
    if (read.ok) texts.push({ name, text: read.content, ...(found.ok ? { real: found.real } : {}) });
    else {
      sayError(ctx, read.error.code === "EISDIR" ? `${cmd}: error reading ${q(name)}: ` : `${cmd}: cannot open ${q(name)} for reading: `, read.error);
      status = 1;
    }
  }
  return { texts, status };
}

/** Prints each input's chosen lines, with ==> name <== headers when there are several operands. */
function print(ctx: CommandContext, operands: string[], texts: { name: string; text: string }[], choose: (lines: string[]) => string[]): void {
  texts.forEach(({ name, text }, i) => {
    if (operands.length > 1) ctx.out(`${i ? "\n" : ""}==> ${name} <==\n`);
    ctx.out(choose(linesOf(text)).join(""));
  });
}

/** The -n value as a sign and a count, or GNU's message when it isn't a number. */
function lineCount(ctx: CommandContext, cmd: string, values: Map<string, string>): { sign: string; n: number } | null {
  const v = values.get("n") ?? "10";
  const m = /^([+-]?)(\d+)$/.exec(v);
  if (!m) {
    ctx.err(`${cmd}: invalid number of lines: ‘${v}’\n`);
    return null;
  }
  return { sign: m[1]!, n: Number(m[2]) };
}

const LINES_SPEC = (what: string) => ({ values: { n: what }, number: "n", long: { lines: "n" } });

const head: Command = {
  name: "head",
  summary: "prints the first lines of files: ten unless -n says",
  spec: { ...LINES_SPEC("how many lines from the top (-n -5: all but the last 5)"), operand: { label: "file", note: pathNote } },
  run(ctx, _flags, operands, values) {
    const count = lineCount(ctx, "head", values);
    if (!count) return 1;
    const { texts, status } = inputs(ctx, "head", operands);
    print(ctx, operands, texts, (lines) => (count.sign === "-" ? lines.slice(0, Math.max(0, lines.length - count.n)) : lines.slice(0, count.n)));
    return status;
  },
};

const tail: Command = {
  name: "tail",
  summary: "prints the last lines of files: ten unless -n says; -f keeps watching",
  spec: {
    ...LINES_SPEC("how many lines from the end (-n +5: from line 5 on)"),
    flags: { f: "follow: keep printing lines as they're added" },
    long: { lines: "n", follow: "f" },
    operand: { label: "file", note: pathNote },
  },
  // GNU's parse_obsolete_option: a first word +N or -N (with an optional f), then at most one file.
  obsolete(words) {
    const [first, second] = words;
    const fits = words.length === 1 || (words.length === 2 && !(second!.startsWith("-") && second!.length > 1)) || (words.length <= 3 && second === "--");
    const m = first !== undefined && fits ? /^([+-])(\d+)(f?)$/.exec(first) : null;
    if (!m) return null;
    const [, sign, digits, follow] = m;
    const n = sign === "+" ? `+${digits}` : digits!;
    const what = sign === "+" ? `from line ${digits} to the end` : `the last ${digits} lines`;
    return { words: ["-n", n, ...(follow ? ["-f"] : []), ...words.slice(1)], note: `${first}: the old way to write -n ${n}${follow ? " -f" : ""}, ${what}${follow ? ", then keep following" : ""}` };
  },
  run(ctx, flags, operands, values) {
    const count = lineCount(ctx, "tail", values);
    if (!count) return 1;
    const sh = ctx.shell;
    const { texts, status } = inputs(ctx, "tail", operands);
    print(ctx, operands, texts, (lines) => (count.sign === "+" ? lines.slice(Math.max(0, count.n - 1)) : count.n ? lines.slice(-count.n) : []));
    if (!flags.has("f") || !operands.length) return status;
    if (!texts.length) {
      ctx.err("tail: no files remaining\n");
      return 1;
    }
    // The shop API keeps writing its log while tail watches: a minute of the clock brings a few requests.
    if (texts.some((t) => t.real === ACCESS_LOG)) {
      const log = sh.fs.lstat(ACCESS_LOG)!;
      const more = moreAccess(Math.max(log.mtime, sh.now), 3);
      log.content = (log.content ?? "") + more.text;
      log.mtime = more.last;
      sh.fs.changes.push({ path: ACCESS_LOG, what: "modified" });
      ctx.out(more.text);
    }
    sh.now += 60;
    ctx.note("tail -f keeps showing new lines until you press Ctrl+C. This practice shell waits one minute of its clock, then stops.");
    return status;
  },
};

const less: Command = {
  name: "less",
  summary: "pages through a file: Space for the next page, b to go back, q to quit",
  spec: { operand: { label: "file", note: pathNote } },
  run(ctx, _flags, operands) {
    const sh = ctx.shell;
    if (!operands.length) {
      if (ctx.stdin === null) ctx.err('Missing filename ("less --help" for help)\n');
      else if (ctx.tty) ctx.page("standard input", ctx.stdin);
      else ctx.out(ctx.stdin);
      return 0;
    }
    const opened: { name: string; text: string }[] = [];
    for (const name of operands) {
      const read = sh.fs.read(sh.resolve(name), sh.who());
      if (read.ok) opened.push({ name, text: read.content });
      else if (read.error.code === "EISDIR") ctx.err(`${name} is a directory\n`);
      else {
        ctx.err(`${name}: ${ERROR_TEXT[read.error.code]}\n`);
        if (read.error.denial) ctx.note(sh.explain(read.error.denial));
      }
    }
    // Not on a terminal, less passes its files through, as cat would.
    if (!ctx.tty) ctx.out(opened.map((o) => o.text).join(""));
    else if (opened[0]) {
      ctx.page(opened[0].name, opened[0].text);
      if (opened.length > 1) ctx.note("less shows one file at a time (:n goes to the next); this practice shell pages only the first.");
    }
    return 0;
  },
};

export const READ: Command[] = [head, tail, less];
