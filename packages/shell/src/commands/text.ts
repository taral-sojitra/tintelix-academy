import { pathNote } from "../args";
import { quoteArg as q } from "../format";
import { byName, type FsError } from "../fs";
import { missing, sayError } from "./basic";
import type { Command, CommandContext } from "./types";

/** A text's lines without their newlines; a last line without one still counts. */
const linesOf = (text: string) => {
  const lines = text.split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines;
};
const bytes = (text: string) => new TextEncoder().encode(text).length;
const fileNote = (w: string, c: { cwd: string; home: string }) => (w === "-" ? "the input piped in" : pathNote(w, c));
const keyboardNote = (cmd: string, example: string) =>
  `${cmd} is waiting for lines from the keyboard, which this practice shell can't type into. Give it a file, or pipe text in: ${example}`;

type Input = { name: string; text: string; regular: boolean };
/** Reads each operand (or the input piped in), reporting the ones that can't be read in the command's own words. */
function readAll(ctx: CommandContext, cmd: string, operands: string[], say: (name: string, error: FsError) => string, example: string) {
  const sh = ctx.shell;
  const read: (Input & { error?: FsError })[] = [];
  for (const name of operands.length ? operands : ["-"]) {
    if (name === "-") {
      if (ctx.stdin === null) ctx.note(keyboardNote(cmd, example));
      read.push({ name, text: ctx.stdin ?? "", regular: !!ctx.stdinFile });
      continue;
    }
    const r = sh.fs.read(sh.resolve(name), sh.who());
    if (r.ok) read.push({ name, text: r.content, regular: true });
    else {
      sayError(ctx, say(name, r.error), r.error);
      read.push({ name, text: "", regular: false, error: r.error });
    }
  }
  return read;
}

const wc: Command = {
  name: "wc",
  summary: "counts lines, words and bytes",
  spec: {
    flags: { l: "count lines", w: "count words", c: "count bytes", m: "count characters" },
    long: { lines: "l", words: "w", bytes: "c", chars: "m" },
    operand: { label: "file", note: fileNote },
  },
  run(ctx, flags, operands) {
    const chosen = ["l", "w", "m", "c"].filter((f) => flags.has(f));
    const want = chosen.length ? chosen : ["l", "w", "c"];
    const inputs = readAll(ctx, "wc", operands, (name) => `wc: ${name}: `, "cat file | wc -l");
    const count = (text: string): Record<string, number> => ({
      l: (text.match(/\n/g) ?? []).length,
      w: (text.match(/[^ \t\n\v\f\r]+/g) ?? []).length,
      m: [...text].length,
      c: bytes(text),
    });
    // GNU's widths: the digits of the regular files' total size, and at least 7 once any input isn't a regular file.
    const shown = inputs.filter((i) => !i.error || i.error.code === "EISDIR");
    let width = 1;
    if (want.length > 1 || operands.length > 1) {
      const total = shown.filter((i) => i.regular).reduce((n, i) => n + bytes(i.text), 0);
      width = Math.max(String(total).length, shown.some((i) => !i.regular) ? 7 : 1);
    }
    const row = (c: Record<string, number>, name?: string) => ctx.out(`${want.map((f) => String(c[f]).padStart(width)).join(" ")}${name === undefined ? "" : ` ${name}`}\n`);
    const totals: Record<string, number> = { l: 0, w: 0, m: 0, c: 0 };
    for (const i of shown) {
      const c = count(i.text);
      for (const f of want) totals[f]! += c[f]!;
      row(c, operands.length ? i.name : undefined);
    }
    if (operands.length > 1) row(totals, "total");
    return inputs.some((i) => i.error) ? 1 : 0;
  },
};

type Key = { start: number; startChar: number; end?: number; endChar: number; opts: string };
/** A -k key, or GNU's message for one it can't read. */
function parseKey(spec: string): Key | string {
  const m = /^(\d*)(?:\.(\d*))?([bfnr]*)(?:,(\d*)(?:\.(\d*))?([bfnr]*))?$/.exec(spec);
  if (!m || m[1] === "") return `sort: invalid number at field start: invalid count at start of ‘${spec}’`;
  if (m[4] === "" || (m[4] === undefined && spec.includes(","))) return `sort: invalid number after ',': invalid count at start of ‘${spec.slice(spec.indexOf(",") + 1)}’`;
  if (Number(m[1]) === 0) return `sort: field number is zero: invalid field specification ‘${spec}’`;
  if (m[2] !== undefined && Number(m[2]) === 0) return `sort: character offset is zero: invalid field specification ‘${spec}’`;
  if (m[4] !== undefined && Number(m[4]) === 0) return `sort: field number is zero: invalid field specification ‘${spec}’`;
  return { start: Number(m[1]), startChar: Number(m[2] ?? 1), ...(m[4] !== undefined ? { end: Number(m[4]) } : {}), endChar: Number(m[5] ?? 0), opts: (m[3] ?? "") + (m[6] ?? "") };
}

const BLANK = /[ \t]/;
/** Where field n (from 1) starts: with a tab character, after the (n-1)th one; without, at the blanks before its word. */
function fieldStart(line: string, n: number, tab: string | undefined): number {
  let at = 0;
  for (let skip = n - 1; skip > 0 && at < line.length; skip--) {
    if (tab !== undefined) {
      const next = line.indexOf(tab, at);
      if (next < 0) return line.length;
      at = next + 1;
    } else {
      while (at < line.length && BLANK.test(line[at]!)) at++;
      while (at < line.length && !BLANK.test(line[at]!)) at++;
    }
  }
  return at;
}
function fieldEnd(line: string, n: number, tab: string | undefined): number {
  const at = fieldStart(line, n, tab);
  if (tab !== undefined) {
    const next = line.indexOf(tab, at);
    return next < 0 ? line.length : next;
  }
  let end = at;
  while (end < line.length && BLANK.test(line[end]!)) end++;
  while (end < line.length && !BLANK.test(line[end]!)) end++;
  return end;
}
const skipBlanks = (line: string, at: number) => {
  while (at < line.length && BLANK.test(line[at]!)) at++;
  return at;
};
/** The number at the start of a key, as sort -n reads it: blanks, a minus, digits and a point; anything else is 0. */
const numberOf = (text: string) => {
  const m = /^[ \t]*(-?(?:\d+\.?\d*|\.\d+))/.exec(text);
  return m ? Number(m[1]) : 0;
};

const sort: Command = {
  name: "sort",
  summary: "sorts lines: by bytes, or by a field, as numbers, or backwards",
  spec: {
    flags: { n: "compare as numbers", r: "reverse the order", u: "drop lines that sort as equal", f: "ignore case", b: "ignore blanks at the start" },
    values: { t: "the character between fields", k: "the field to sort by: 2, 2,2, 4,4n …", o: "the file to write the result to" },
    repeat: ["k"],
    long: { "numeric-sort": "n", reverse: "r", unique: "u", "ignore-case": "f", "ignore-leading-blanks": "b", "field-separator": "t", key: "k", output: "o" },
    operand: { label: "file", note: fileNote },
  },
  run(ctx, flags, operands, values) {
    const sh = ctx.shell;
    const tab = values.get("t");
    if (tab !== undefined && [...tab].length !== 1) {
      ctx.err(`sort: multi-character tab ‘${tab}’\n`);
      return 2;
    }
    const keys: Key[] = [];
    for (const spec of values.get("k")?.split("\n") ?? []) {
      const key = parseKey(spec);
      if (typeof key === "string") {
        ctx.err(`${key}\n`);
        return 2;
      }
      keys.push(key);
    }
    const global = [...flags].filter((f) => "bfnr".includes(f)).join("");
    // A key with none of its own options takes the global ones.
    const order = keys.length ? keys.map((k) => ({ ...k, opts: k.opts || global })) : [{ start: 1, startChar: 1, endChar: 0, opts: global } as Key];

    const inputs = readAll(ctx, "sort", operands, (name, e) => (e.code === "EISDIR" ? `sort: read failed: ${name}: ` : `sort: cannot read: ${name}: `), "cat file | sort");
    // sort reads everything before it writes: one unreadable file means no output at all.
    if (inputs.some((i) => i.error)) return 2;
    const lines = inputs.flatMap((i) => linesOf(i.text));

    const keyText = (line: string, k: Key) => {
      const whole = k === order[0] && !keys.length;
      let from = whole ? 0 : fieldStart(line, k.start, tab);
      if (k.opts.includes("b")) from = skipBlanks(line, from);
      from = Math.min(line.length, from + k.startChar - 1);
      let to = line.length;
      if (!whole && k.end !== undefined) {
        if (k.endChar) {
          let at = fieldStart(line, k.end, tab);
          if (k.opts.includes("b")) at = skipBlanks(line, at);
          to = Math.min(line.length, at + k.endChar);
        } else to = fieldEnd(line, k.end, tab);
      }
      return to > from ? line.slice(from, to) : "";
    };
    const compareKeys = (a: string, b: string) => {
      for (const k of order) {
        let x = keyText(a, k);
        let y = keyText(b, k);
        let r: number;
        if (k.opts.includes("n")) r = Math.sign(numberOf(x) - numberOf(y));
        else {
          if (k.opts.includes("f")) [x, y] = [x.toUpperCase(), y.toUpperCase()];
          r = byName(x, y);
        }
        if (r) return k.opts.includes("r") ? -r : r;
      }
      return 0;
    };
    const unique = flags.has("u");
    // Lines that compare equal fall back to their bytes, reversed by -r, unless -u keeps them in the order read.
    const sorted = lines
      .map((line, i) => ({ line, i }))
      .sort((a, b) => compareKeys(a.line, b.line) || (unique ? a.i - b.i : (flags.has("r") ? -1 : 1) * byName(a.line, b.line)) || a.i - b.i)
      .map((x) => x.line);
    const kept = unique ? sorted.filter((line, i) => i === 0 || compareKeys(sorted[i - 1]!, line) !== 0) : sorted;
    const text = kept.map((l) => `${l}\n`).join("");
    const outFile = values.get("o");
    if (outFile === undefined) {
      ctx.out(text);
      return 0;
    }
    const w = sh.fs.write(sh.resolve(outFile), text, sh.who(), sh.now, { umask: sh.umask() });
    if (!w.ok) {
      sayError(ctx, `sort: open failed: ${outFile}: `, w.error);
      return 2;
    }
    return 0;
  },
};

const uniq: Command = {
  name: "uniq",
  summary: "drops a line that repeats the one above it; -c counts the repeats",
  spec: {
    flags: { c: "count how many times each line repeats", d: "only the lines that repeat", u: "only the lines that don't repeat" },
    long: { count: "c", repeated: "d", unique: "u" },
    operand: { label: "file", note: (w, c, i) => (i === 1 ? "the file to write to" : fileNote(w, c)) },
  },
  run(ctx, flags, operands) {
    const sh = ctx.shell;
    if (operands.length > 2) return missing(ctx, "uniq", `extra operand ‘${operands[2]}’`);
    const [input] = readAll(ctx, "uniq", operands.slice(0, 1), (name, e) => (e.code === "EISDIR" ? `uniq: error reading ${q(name)}: ` : `uniq: ${name}: `), "sort file | uniq");
    if (input!.error) return 1;
    let text = "";
    const lines = linesOf(input!.text);
    for (let i = 0; i < lines.length; ) {
      let n = 1;
      while (i + n < lines.length && lines[i + n] === lines[i]) n++;
      const show = (n > 1 || !flags.has("d")) && (n === 1 || !flags.has("u"));
      if (show) text += `${flags.has("c") ? `${String(n).padStart(7)} ` : ""}${lines[i]}\n`;
      i += n;
    }
    if (operands[1] === undefined) {
      ctx.out(text);
      return 0;
    }
    const w = sh.fs.write(sh.resolve(operands[1]), text, sh.who(), sh.now, { umask: sh.umask() });
    if (w.ok) return 0;
    sayError(ctx, `uniq: ${operands[1]}: `, w.error);
    return 1;
  },
};

type Range = [number, number];
/** cut's LIST: N, N-, -M and N-M, comma separated; GNU's message when it isn't one. */
function parseList(list: string, fields: boolean): Range[] | string {
  const ranges: Range[] = [];
  for (const item of list.split(",")) {
    const m = /^(\d*)(-?)(\d*)$/.exec(item);
    if (!m || (m[1] === "" && m[3] === "" && m[2] === "")) return fields ? `invalid field value ‘${item}’` : `invalid byte/character position ‘${item}’`;
    if (m[1] === "" && m[3] === "") return `invalid range with no endpoint: ${item}`;
    const from = m[1] === "" ? 1 : Number(m[1]);
    const to = m[2] ? (m[3] === "" ? Infinity : Number(m[3])) : from;
    if (from === 0 || to === 0) return fields ? "fields are numbered from 1" : "byte/character positions are numbered from 1";
    if (to < from) return "invalid decreasing range";
    ranges.push([from, to]);
  }
  return ranges;
}

const cut: Command = {
  name: "cut",
  summary: "keeps chosen fields or characters of each line",
  spec: {
    flags: { s: "skip lines that have no delimiter" },
    values: { d: "the character between fields (a tab unless you say)", f: "the fields to keep: 2, 1,3, 2-", c: "the characters to keep: 1-10", b: "the bytes to keep" },
    long: { delimiter: "d", fields: "f", characters: "c", bytes: "b", "only-delimited": "s" },
    operand: { label: "file", note: fileNote },
  },
  run(ctx, flags, operands, values) {
    const lists = (["b", "c", "f"] as const).filter((k) => values.has(k));
    if (lists.length > 1) return missing(ctx, "cut", "only one list may be specified");
    const delim = values.get("d");
    if (delim !== undefined && [...delim].length !== 1) return missing(ctx, "cut", "the delimiter must be a single character");
    const mode = lists[0];
    if (!mode) return missing(ctx, "cut", "you must specify a list of bytes, characters, or fields");
    if (delim !== undefined && mode !== "f") return missing(ctx, "cut", "an input delimiter may be specified only when operating on fields");
    if (flags.has("s") && mode !== "f") return missing(ctx, "cut", "suppressing non-delimited lines makes sense\n\tonly when operating on fields");
    const ranges = parseList(values.get(mode)!, mode === "f");
    if (typeof ranges === "string") return missing(ctx, "cut", ranges);
    const keep = (n: number) => ranges.some(([a, b]) => n >= a && n <= b);
    const d = delim ?? "\t";

    const inputs = readAll(ctx, "cut", operands, (name) => `cut: ${name}: `, "cat file | cut -d, -f2");
    for (const input of inputs) {
      for (const line of linesOf(input.text)) {
        if (mode === "f") {
          if (!line.includes(d)) {
            if (!flags.has("s")) ctx.out(`${line}\n`);
            continue;
          }
          ctx.out(`${line.split(d).filter((_, i) => keep(i + 1)).join(d)}\n`);
        } else {
          // GNU's cut counts -c in bytes, like -b.
          const b = new TextEncoder().encode(line);
          ctx.out(`${new TextDecoder().decode(b.filter((_, i) => keep(i + 1)))}\n`);
        }
      }
    }
    return inputs.some((i) => i.error) ? 1 : 0;
  },
};

const CLASSES: Record<string, string> = {
  lower: "abcdefghijklmnopqrstuvwxyz",
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  digit: "0123456789",
  space: " \t\n\v\f\r",
  blank: " \t",
  punct: "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~",
};
CLASSES.alpha = CLASSES.upper! + CLASSES.lower!;
CLASSES.alnum = CLASSES.digit! + CLASSES.alpha!;
const ESCAPES: Record<string, string> = { n: "\n", t: "\t", r: "\r", a: "\x07", b: "\b", f: "\f", v: "\v", "\\": "\\" };

/** A tr set as its characters in order: escapes, ranges and [:class:] spelled out; GNU's message for a backwards range. */
function expandSet(set: string): string[] | string {
  const chars: string[] = [];
  const src = [...set];
  const one = (i: number): [string, number] => {
    if (src[i] === "\\" && i + 1 < src.length) {
      const oct = /^[0-7]{1,3}/.exec(src.slice(i + 1, i + 4).join(""));
      if (oct) return [String.fromCharCode(parseInt(oct[0], 8)), i + 1 + oct[0].length];
      return [ESCAPES[src[i + 1]!] ?? src[i + 1]!, i + 2];
    }
    return [src[i]!, i + 1];
  };
  for (let i = 0; i < src.length; ) {
    const cls = /^\[:([a-z]+):\]/.exec(src.slice(i).join(""));
    if (cls && CLASSES[cls[1]!] !== undefined) {
      chars.push(...CLASSES[cls[1]!]!);
      i += cls[0].length;
      continue;
    }
    const [c, next] = one(i);
    if (src[next] === "-" && next + 1 < src.length) {
      const [to, after] = one(next + 1);
      if (to.codePointAt(0)! < c.codePointAt(0)!) return `tr: range-endpoints of '${src.slice(i, after).join("")}' are in reverse collating sequence order`;
      for (let x = c.codePointAt(0)!; x <= to.codePointAt(0)!; x++) chars.push(String.fromCodePoint(x));
      i = after;
      continue;
    }
    chars.push(c);
    i = next;
  }
  return chars;
}

const tr: Command = {
  name: "tr",
  summary: "swaps, deletes or squeezes characters in what's piped in",
  spec: {
    flags: { d: "delete the characters in the set", s: "squeeze a run of the same character down to one" },
    long: { delete: "d", "squeeze-repeats": "s" },
    operand: { label: "set", note: (_w, _c, i) => (i === 0 ? "the characters to find" : "what each one becomes") },
  },
  run(ctx, flags, operands) {
    const del = flags.has("d");
    const squeeze = flags.has("s");
    const need = del && squeeze ? 2 : del || squeeze ? 1 : 2;
    const most = del && !squeeze ? 1 : 2;
    if (!operands.length) return missing(ctx, "tr");
    if (operands.length < need) {
      const why = del ? "Two strings must be given when both deleting and squeezing repeats." : "Two strings must be given when translating.";
      return missing(ctx, "tr", `missing operand after ‘${operands.at(-1)}’\n${why}`);
    }
    if (operands.length > most) {
      const extra = `extra operand ‘${operands[most]}’`;
      return missing(ctx, "tr", del && !squeeze && operands.length === 2 ? `${extra}\nOnly one string may be given when deleting without squeezing repeats.` : extra);
    }
    const sets: string[][] = [];
    for (const s of operands) {
      const e = expandSet(s);
      if (typeof e === "string") {
        ctx.err(`${e}\n`);
        return 1;
      }
      sets.push(e);
    }
    const [one, two] = sets as [string[], string[] | undefined];
    if (!del && two !== undefined && !two.length && one.length) {
      ctx.err("tr: when not truncating set1, string2 must be non-empty\n");
      return 1;
    }
    if (ctx.stdin === null) ctx.note(keyboardNote("tr", "cat file | tr a-z A-Z"));
    let chars = [...(ctx.stdin ?? "")];
    if (del) {
      const gone = new Set(one);
      chars = chars.filter((c) => !gone.has(c));
    } else if (two !== undefined) {
      const map = new Map<string, string>();
      one.forEach((c, i) => map.set(c, two[Math.min(i, two.length - 1)]!));
      chars = chars.map((c) => map.get(c) ?? c);
    }
    if (squeeze) {
      const set = new Set(two ?? one);
      chars = chars.filter((c, i) => !(i > 0 && c === chars[i - 1] && set.has(c)));
    }
    ctx.out(chars.join(""));
    return 0;
  },
};

const tee: Command = {
  name: "tee",
  summary: "passes what's piped in along, and saves a copy in each file",
  spec: { flags: { a: "add to the end of the files instead of replacing them" }, long: { append: "a" }, operand: { label: "file", note: pathNote } },
  run(ctx, flags, operands) {
    const sh = ctx.shell;
    if (ctx.stdin === null) ctx.note(keyboardNote("tee", "echo hi | tee file"));
    const text = ctx.stdin ?? "";
    let status = 0;
    for (const name of operands) {
      const w = sh.fs.write(sh.resolve(name), text, sh.who(), sh.now, { umask: sh.umask(), append: flags.has("a") });
      if (!w.ok) {
        sayError(ctx, `tee: ${name}: `, w.error);
        status = 1;
      }
    }
    ctx.out(text);
    return status;
  },
};

export const TEXT: Command[] = [wc, sort, uniq, cut, tr, tee];
