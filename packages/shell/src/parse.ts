/**
 * Command lines, read the way bash reads them: words with quotes and escapes, variables, `~`, pipes, redirects, and
 * `&&`, `||` and `;` between commands (the Linux design, "Command lines"). Expansion happens later, when a line runs.
 */

export type WordPart = { kind: "text"; text: string; quoted: boolean } | { kind: "var"; name: string; quoted: boolean } | { kind: "tilde" } | { kind: "sub"; line: string; quoted: boolean };

export interface Word {
  raw: string;
  parts: WordPart[];
}

export type RedirectOp = ">" | ">>" | "<" | "2>" | "2>>" | "2>&1";

export interface Redirect {
  op: RedirectOp;
  target?: Word;
}

/** One command with its words and redirects, and where it sits in the line. */
export interface Simple {
  words: Word[];
  redirects: Redirect[];
  start: number;
  end: number;
}

/** A pipeline, and how the next one follows it. */
export interface Item {
  pipeline: Simple[];
  then?: "&&" | "||" | ";";
}

type Op = RedirectOp | "|" | "||" | "&&" | ";" | ";;" | "&";
type Token = { type: "word"; word: Word; start: number; end: number } | { type: "op"; op: Op; start: number; end: number };

const BLANK = /[ \t]/;
const ENDS_WORD = /[ \t|&;<>]/;
const NAME = /[A-Za-z_][A-Za-z0-9_]*/y;

class Unterminated extends Error {}

function push(parts: WordPart[], text: string, quoted: boolean) {
  if (!text) return;
  const last = parts.at(-1);
  if (last?.kind === "text" && last.quoted === quoted) last.text += text;
  else parts.push({ kind: "text", text, quoted });
}

/** Reads `$NAME`, `${NAME}` or `$?` at `i` (the `$`); returns the part and where it ends, or null for a plain `$`. */
function variable(line: string, i: number, quoted: boolean): [WordPart, number] | null {
  const next = line[i + 1];
  if (next === "?" || next === "$") return [{ kind: "var", name: next, quoted }, i + 2];
  if (next === "{") {
    const close = line.indexOf("}", i + 2);
    const name = close < 0 ? "" : line.slice(i + 2, close);
    return /^[A-Za-z_][A-Za-z0-9_]*$|^\?$/.test(name) ? [{ kind: "var", name, quoted }, close + 1] : null;
  }
  NAME.lastIndex = i + 1;
  const m = NAME.exec(line);
  return m ? [{ kind: "var", name: m[0], quoted }, i + 1 + m[0].length] : null;
}

/** Reads `$(…)` at `i` (the `$`), quotes and nested parentheses inside it; returns the inner line and where it ends. */
function substitution(line: string, i: number, quoted: boolean): [WordPart, number] {
  let depth = 1;
  let j = i + 2;
  while (j < line.length) {
    const c = line[j]!;
    if (c === "\\") j += 2;
    else if (c === "'") {
      const close = line.indexOf("'", j + 1);
      if (close < 0) throw new Unterminated("'");
      j = close + 1;
    } else if (c === '"') {
      j++;
      while (j < line.length && line[j] !== '"') j += line[j] === "\\" ? 2 : 1;
      if (j >= line.length) throw new Unterminated('"');
      j++;
    } else {
      if (c === "(") depth++;
      if (c === ")" && --depth === 0) return [{ kind: "sub", line: line.slice(i + 2, j), quoted }, j + 1];
      j++;
    }
  }
  throw new Unterminated(")");
}

function tokenize(line: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < line.length) {
    const c = line[i]!;
    if (BLANK.test(c)) {
      i++;
      continue;
    }
    if (c === "#") break;
    const op = (["2>&1", "2>>", ";;", "&&", "||", ">>", "2>", "|", ";", ">", "<", "&"] as const).find((o) => line.startsWith(o, i) && (!o.startsWith("2") || i === 0 || BLANK.test(line[i - 1]!) || /[|&;<>]/.test(line[i - 1]!)));
    if (op) {
      tokens.push({ type: "op", op, start: i, end: i + op.length });
      i += op.length;
      continue;
    }
    const start = i;
    const parts: WordPart[] = [];
    if (c === "~" && (i + 1 === line.length || line[i + 1] === "/" || ENDS_WORD.test(line[i + 1]!))) {
      parts.push({ kind: "tilde" });
      i++;
    }
    while (i < line.length && !ENDS_WORD.test(line[i]!)) {
      const d = line[i]!;
      if (d === "'") {
        const close = line.indexOf("'", i + 1);
        if (close < 0) throw new Unterminated("'");
        push(parts, line.slice(i + 1, close), true);
        if (close === i + 1 && !parts.length) parts.push({ kind: "text", text: "", quoted: true });
        i = close + 1;
      } else if (d === '"') {
        i++;
        const before = parts.length;
        while (line[i] !== '"') {
          if (i >= line.length) throw new Unterminated('"');
          const e = line[i]!;
          if (e === "\\" && /["\\$`]/.test(line[i + 1] ?? "")) {
            push(parts, line[i + 1]!, true);
            i += 2;
          } else if (e === "$" && line[i + 1] === "(" && line[i + 2] !== "(") {
            const [part, end] = substitution(line, i, true);
            parts.push(part);
            i = end;
          } else if (e === "$" && variable(line, i, true)) {
            const [part, end] = variable(line, i, true)!;
            parts.push(part);
            i = end;
          } else {
            push(parts, e, true);
            i++;
          }
        }
        if (parts.length === before) parts.push({ kind: "text", text: "", quoted: true });
        i++;
      } else if (d === "\\") {
        push(parts, line[i + 1] ?? "", true);
        i += 2;
      } else if (d === "$" && line[i + 1] === "(" && line[i + 2] !== "(") {
        const [part, end] = substitution(line, i, false);
        parts.push(part);
        i = end;
      } else if (d === "$" && variable(line, i, false)) {
        const [part, end] = variable(line, i, false)!;
        parts.push(part);
        i = end;
      } else {
        push(parts, d, false);
        i++;
      }
    }
    tokens.push({ type: "word", word: { raw: line.slice(start, i), parts }, start, end: i });
  }
  return tokens;
}

const syntax = (token: string) => ({ ok: false as const, message: `bash: syntax error near unexpected token \`${token}'` });

/** Reads a whole command line into pipelines joined by `&&`, `||` and `;`. A blank line or a comment gives none. */
export function parseLine(line: string): { ok: true; items: Item[] } | { ok: false; message: string } {
  let tokens: Token[];
  try {
    tokens = tokenize(line);
  } catch (e) {
    if (e instanceof Unterminated) return { ok: false, message: `bash: unexpected EOF while looking for matching \`${e.message}'` };
    throw e;
  }
  const items: Item[] = [];
  let pipeline: Simple[] = [];
  let simple: Simple | null = null;
  const fresh = (start: number): Simple => ({ words: [], redirects: [], start, end: start });

  for (let k = 0; k < tokens.length; k++) {
    const t = tokens[k]!;
    if (t.type === "word") {
      simple ??= fresh(t.start);
      simple.words.push(t.word);
      simple.end = t.end;
      continue;
    }
    switch (t.op) {
      case "&":
        return { ok: false, message: "bash: this practice shell can't run commands in the background (&)" };
      case ";;":
        return syntax(";;");
      case ">":
      case ">>":
      case "<":
      case "2>":
      case "2>>": {
        const next = tokens[k + 1];
        if (!next) return syntax("newline");
        if (next.type === "op") return syntax(next.op);
        simple ??= fresh(t.start);
        simple.redirects.push({ op: t.op, target: next.word });
        simple.end = next.end;
        k++;
        break;
      }
      case "2>&1":
        simple ??= fresh(t.start);
        simple.redirects.push({ op: "2>&1" });
        simple.end = t.end;
        break;
      case "|":
        if (!simple) return syntax("|");
        pipeline.push(simple);
        simple = null;
        break;
      default:
        if (!simple) return syntax(t.op);
        pipeline.push(simple);
        items.push({ pipeline, then: t.op });
        pipeline = [];
        simple = null;
    }
  }
  if (simple) {
    pipeline.push(simple);
    items.push({ pipeline });
  } else if (pipeline.length || (items.length && items.at(-1)!.then !== ";")) {
    return syntax("newline");
  }
  return { ok: true, items };
}
