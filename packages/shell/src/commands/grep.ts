import { pathNote } from "../args";
import { compileGrepWithWarning } from "../regex";
import { sayError } from "./basic";
import type { Command, CommandContext } from "./types";

const within = (folder: string, name: string) => (folder === "" ? name : folder.endsWith("/") ? `${folder}${name}` : `${folder}/${name}`);
const linesOf = (text: string) => {
  const lines = text.split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines;
};

/** A line's pieces: plain text and the regex's non-empty matches, for marking. */
function pieces(re: RegExp, line: string): { text: string; match: boolean }[] {
  const out: { text: string; match: boolean }[] = [];
  re.lastIndex = 0;
  let at = 0;
  for (let m = re.exec(line); m; m = re.exec(line)) {
    if (!m[0]) {
      re.lastIndex++;
      continue;
    }
    if (m.index > at) out.push({ text: line.slice(at, m.index), match: false });
    out.push({ text: m[0], match: true });
    at = m.index + m[0].length;
  }
  if (at < line.length) out.push({ text: line.slice(at), match: false });
  return out;
}

const grep: Command = {
  name: "grep",
  summary: "prints the lines that match a pattern",
  spec: {
    flags: {
      i: "ignore case",
      v: "the lines that don't match",
      n: "number each line",
      c: "only count the matching lines",
      l: "only name the files that match",
      L: "only name the files that don't match",
      r: "search folders, and everything in them",
      R: "search folders, following links too",
      w: "match whole words only",
      x: "match whole lines only",
      E: "extended patterns: ( | + ? { work without backslashes",
      F: "the pattern is plain text, not a pattern",
      o: "print only the matching parts",
      h: "don't name the files",
      H: "name the file on every line",
      q: "print nothing: the exit status says whether it matched",
      s: "don't report files that can't be read",
    },
    values: { e: "a pattern; give -e more than once for any of several", "color-when": "when to mark matches in color" },
    repeat: ["e"],
    long: {
      "ignore-case": "i",
      "invert-match": "v",
      "line-number": "n",
      count: "c",
      "files-with-matches": "l",
      "files-without-match": "L",
      recursive: "r",
      "dereference-recursive": "R",
      "word-regexp": "w",
      "line-regexp": "x",
      "extended-regexp": "E",
      "fixed-strings": "F",
      "only-matching": "o",
      "no-filename": "h",
      "with-filename": "H",
      quiet: "q",
      silent: "q",
      "no-messages": "s",
      regexp: "e",
      color: "color-when",
      colour: "color-when",
    },
    operand: { label: "file", note: pathNote, split: (w, i) => (i === 0 ? [{ text: w, role: "operand", label: "pattern", note: "what to look for in each line" }] : null) },
  },
  run(ctx, flags, operands, values) {
    const sh = ctx.shell;
    const who = sh.who();
    const fromE = values.get("e");
    const patternText = fromE ?? operands[0];
    if (patternText === undefined) {
      ctx.err("Usage: grep [OPTION]... PATTERNS [FILE]...\nTry 'grep --help' for more information.\n");
      return 2;
    }
    const compiled = compileGrepWithWarning(patternText.split("\n"), { extended: flags.has("E"), fixed: flags.has("F"), ignoreCase: flags.has("i"), word: flags.has("w"), line: flags.has("x") });
    if (typeof compiled.re === "string") {
      ctx.err(`grep: ${compiled.re}\n`);
      return 2;
    }
    if (compiled.warning) ctx.err(`grep: ${compiled.warning}\n`);
    const re = compiled.re;
    const recursive = flags.has("r") || flags.has("R");
    let files = fromE === undefined ? operands.slice(1) : operands;
    // grep -r with no file searches the working folder, naming files without ./ in front.
    const implicitDot = recursive && !files.length;
    if (implicitDot) files = ["."];
    // GNU names a file when there are several, or when -r found it inside a folder: one file given on its own isn't named.
    const named = (top: boolean) => !flags.has("h") && (flags.has("H") || files.length > 1 || (recursive && !top));
    let selectedAny = false;
    let trouble = false;
    let done = false;
    const color = values.get("color-when") !== "never";

    const search = (name: string, text: string, top: boolean) => {
      let count = 0;
      const prefix = named(top) ? `${name}:` : "";
      for (const [n, line] of linesOf(text).entries()) {
        re.lastIndex = 0;
        if (re.test(line) === flags.has("v")) continue;
        count++;
        selectedAny = true;
        if (flags.has("q")) {
          done = true;
          return;
        }
        if (flags.has("l") || flags.has("L") || flags.has("c")) continue;
        const lead = `${prefix}${flags.has("n") ? `${n + 1}:` : ""}`;
        if (flags.has("o")) {
          if (!flags.has("v")) for (const p of pieces(re, line).filter((x) => x.match)) {
            ctx.out(lead);
            if (color) ctx.mark(p.text);
            else ctx.out(p.text);
            ctx.out("\n");
          }
          continue;
        }
        ctx.out(lead);
        if (flags.has("v") || !color) ctx.out(line);
        else for (const p of pieces(re, line)) (p.match ? ctx.mark : ctx.out)(p.text);
        ctx.out("\n");
      }
      if (flags.has("l") && count) ctx.out(`${name}\n`);
      else if (flags.has("L") && !count) ctx.out(`${name}\n`);
      else if (flags.has("c") && !flags.has("l") && !flags.has("L")) ctx.out(`${prefix}${count}\n`);
    };

    const visit = (shown: string, top: boolean) => {
      if (done) return;
      const abs = sh.resolve(shown || ".");
      // -r follows links named on the command line, -R every link.
      const self = sh.fs.lookup(abs, who, top || flags.has("R"));
      if (!self.ok) {
        if (!flags.has("s")) sayError(ctx, `grep: ${shown}: `, self.error);
        trouble = true;
        return;
      }
      if (self.node.kind === "link") return;
      if (self.node.kind === "dir") {
        if (!recursive) {
          if (!flags.has("s")) ctx.err(`grep: ${shown}: Is a directory\n`);
          trouble = true;
          return;
        }
        const listed = sh.fs.list(abs, who);
        if (!listed.ok) {
          if (!flags.has("s")) sayError(ctx, `grep: ${shown}: `, listed.error);
          trouble = true;
          return;
        }
        for (const [name] of listed.entries) visit(within(shown, name), false);
        return;
      }
      const read = sh.fs.read(abs, who);
      if (!read.ok) {
        if (!flags.has("s")) sayError(ctx, `grep: ${shown}: `, read.error);
        trouble = true;
        return;
      }
      search(shown, read.content, top);
    };

    if (!files.length) search("(standard input)", stdinOf(ctx), true);
    else for (const f of files) visit(implicitDot ? "" : f, !implicitDot);
    if (selectedAny && (flags.has("q") || !trouble)) return 0;
    return trouble ? 2 : 1;
  },
};

function stdinOf(ctx: CommandContext): string {
  if (ctx.stdin === null) ctx.note("grep is waiting for lines from the keyboard, which this practice shell can't type into. Give it a file, or pipe text in: cat file | grep word");
  return ctx.stdin ?? "";
}

export const GREP: Command[] = [grep];
