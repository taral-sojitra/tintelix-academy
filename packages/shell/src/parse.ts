/**
 * Command lines and scripts, read the way bash reads them (the Linux design, "Command lines"): words with quotes and
 * escapes, variables, ~, pipes, redirects and heredocs, `&&`, `||`, `;` and newlines between commands, and the
 * compound commands a script uses (if, for, while, until, { }, ( ), functions, (( )) and [[ ]]). Expansion happens
 * later, when a command runs. Input that stops part-way (an open quote, an if without fi) is incomplete, not wrong:
 * at the prompt it asks for more lines, as bash's `> ` does.
 */

export type ParamOp = ":-" | ":=" | ":+" | "-" | "=" | "+" | "#" | "##" | "%" | "%%" | "len" | "unsupported";

export type WordPart =
  | { kind: "text"; text: string; quoted: boolean }
  | { kind: "var"; name: string; quoted: boolean }
  | { kind: "param"; name: string; op: ParamOp; arg?: Word; raw: string; quoted: boolean }
  | { kind: "tilde" }
  | { kind: "sub"; line: string; quoted: boolean }
  | { kind: "arith"; expr: string; quoted: boolean };

export interface Word {
  raw: string;
  parts: WordPart[];
}

export type RedirectOp = ">" | ">>" | "<" | "2>" | "2>>" | "2>&1" | ">&2" | "&>" | "&>>" | "<<" | "<<-" | "<<<";

export interface Redirect {
  op: RedirectOp;
  target?: Word;
  /** A heredoc's text; with an unquoted delimiter it expands like a double-quoted word (`bodyWord`). */
  body?: string;
  bodyWord?: Word;
}

export interface Assign {
  name: string;
  append: boolean;
  value: Word;
}

/** A command with its words and redirects, and where it sits in the line. */
export interface Simple {
  kind: "simple";
  assigns: Assign[];
  words: Word[];
  redirects: Redirect[];
  start: number;
  end: number;
  line: number;
}

interface Compound {
  redirects: Redirect[];
  line: number;
}

export type Command =
  | Simple
  | (Compound & { kind: "if"; branches: { cond: Item[]; body: Item[] }[]; otherwise?: Item[] })
  | (Compound & { kind: "for"; name: string; words: Word[] | null; body: Item[] })
  | (Compound & { kind: "cfor"; init: string; cond: string; step: string; body: Item[] })
  | (Compound & { kind: "while" | "until"; cond: Item[]; body: Item[] })
  | (Compound & { kind: "group" | "subshell"; body: Item[] })
  | (Compound & { kind: "function"; name: string; body: Command; text: string })
  | (Compound & { kind: "arith"; expr: string })
  | (Compound & { kind: "test"; words: Word[] })
  | (Compound & { kind: "unsupported"; feature: string });

/** A pipeline, and how the next one follows it. */
export interface Item {
  pipeline: Command[];
  bang: boolean;
  then?: "&&" | "||" | ";" | "\n";
  line: number;
}

export type ParseResult = { ok: true; items: Item[] } | { ok: false; message: string; incomplete: boolean; line: number; text?: string };

type Op = "|" | "||" | "&&" | ";" | ";;" | "&" | "(" | ")" | RedirectOp;
type Token =
  | { type: "word"; word: Word; start: number; end: number; line: number }
  | { type: "op"; op: Op; start: number; end: number; line: number }
  | { type: "newline"; start: number; end: number; line: number }
  | { type: "arith"; expr: string; start: number; end: number; line: number }
  | { type: "eof"; start: number; end: number; line: number };

const BLANK = /[ \t]/;
const ENDS_WORD = /[ \t\n|&;<>()]/;
const NAME = /[A-Za-z_][A-Za-z0-9_]*/y;
const IS_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const RESERVED = new Set(["if", "then", "elif", "else", "fi", "for", "in", "do", "done", "while", "until", "case", "esac", "function", "{", "}", "!", "[[", "]]", "select"]);
/** Words that end a list: seeing one where a command should start ends the list, or is a syntax error. */
const CLOSERS = new Set(["then", "elif", "else", "fi", "do", "done", "}", "esac"]);

/** Input ended inside something open: an unclosed quote names the quote, everything else is an unexpected end. */
class Incomplete extends Error {
  constructor(
    readonly quote?: string,
    /** The line an unclosed quote opened on, which bash names. */
    readonly at?: number,
  ) {
    super(quote ?? "eof");
  }
}
class SyntaxErr extends Error {
  constructor(
    readonly token: string,
    readonly line: number,
  ) {
    super(token);
  }
}

function push(parts: WordPart[], text: string, quoted: boolean) {
  if (!text) return;
  const last = parts.at(-1);
  if (last?.kind === "text" && last.quoted === quoted) last.text += text;
  else parts.push({ kind: "text", text, quoted });
}

/** Where a matching close paren is, from `j` (just inside), skipping quotes and nested pairs. */
function closeParen(text: string, j: number, depth = 1): number {
  while (j < text.length) {
    const c = text[j]!;
    if (c === "\\") j += 2;
    else if (c === "'") {
      const close = text.indexOf("'", j + 1);
      if (close < 0) throw new Incomplete("'");
      j = close + 1;
    } else if (c === '"') {
      j++;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      if (j >= text.length) throw new Incomplete('"');
      j++;
    } else {
      if (c === "(") depth++;
      if (c === ")" && --depth === 0) return j;
      j++;
    }
  }
  throw new Incomplete(")");
}

/** Reads `${…}` at `i` (the `$`): a name, `${#name}`, or a name with an operator and a word after it. */
function braced(text: string, i: number, quoted: boolean): [WordPart, number] {
  let depth = 1;
  let j = i + 2;
  while (j < text.length && depth) {
    const c = text[j]!;
    if (c === "\\") j++;
    else if (c === "{") depth++;
    else if (c === "}") depth--;
    else if (c === "'" && !quoted) {
      const close = text.indexOf("'", j + 1);
      if (close < 0) throw new Incomplete("'");
      j = close;
    }
    j++;
  }
  if (depth) throw new Incomplete();
  const inner = text.slice(i + 2, j - 1);
  const raw = text.slice(i, j);
  const length = /^#([A-Za-z_][A-Za-z0-9_]*|[0-9]+|[@#?*])$/.exec(inner);
  if (length) return [{ kind: "param", name: length[1]!, op: "len", raw, quoted }, j];
  if (/^([A-Za-z_][A-Za-z0-9_]*|[0-9]+|[@#?*$!])$/.test(inner)) return [{ kind: "var", name: inner, quoted }, j];
  const m = /^([A-Za-z_][A-Za-z0-9_]*|[0-9]+|[@*])(:-|:=|:\+|##|%%|-|=|\+|#|%)([\s\S]*)$/.exec(inner);
  if (m) return [{ kind: "param", name: m[1]!, op: m[2] as ParamOp, arg: wordOf(m[3]!, quoted || m[2]!.startsWith("#") || m[2]!.startsWith("%") ? "pattern" : "plain", quoted), raw, quoted }, j];
  return [{ kind: "param", name: inner, op: "unsupported", raw, quoted }, j];
}

/** Reads a `$` expansion at `i`: `$(( ))`, `$( )`, `${ }`, `$NAME`, `$1`, `$?` and the other specials; null for a plain `$`. */
function dollar(text: string, i: number, quoted: boolean): [WordPart, number] | null {
  const next = text[i + 1];
  if (next === "(" && text[i + 2] === "(") {
    const close = closeParen(text, i + 3, 2);
    // $(( … )) needs its two closing parens together; anything else is a command substitution starting with (.
    if (text[close - 1] === ")") return [{ kind: "arith", expr: text.slice(i + 3, close - 1), quoted }, close + 1];
  }
  if (next === "(") {
    const close = closeParen(text, i + 2);
    return [{ kind: "sub", line: text.slice(i + 2, close), quoted }, close + 1];
  }
  if (next === "{") return braced(text, i, quoted);
  if (next !== undefined && /[?$#@*!0-9-]/.test(next)) return [{ kind: "var", name: next, quoted }, i + 2];
  NAME.lastIndex = i + 1;
  const m = NAME.exec(text);
  return m ? [{ kind: "var", name: m[0], quoted }, i + 1 + m[0].length] : null;
}

/** A backquoted command substitution at `i`. */
function backquote(text: string, i: number, quoted: boolean): [WordPart, number] {
  let j = i + 1;
  let line = "";
  while (j < text.length && text[j] !== "`") {
    if (text[j] === "\\" && /[`\\$]/.test(text[j + 1] ?? "")) {
      line += text[j + 1];
      j += 2;
    } else line += text[j++];
  }
  if (j >= text.length) throw new Incomplete("`");
  return [{ kind: "sub", line, quoted }, j + 1];
}

/**
 * The parts of a piece of text read as a word on its own: a `${x:-…}` argument, a heredoc body. A body (`heredoc`)
 * has no quotes, only `$` and backslash before `$`, backquote and backslash; a pattern keeps its quoting.
 */
function wordOf(text: string, mode: "plain" | "pattern" | "heredoc", quoted: boolean): Word {
  const parts: WordPart[] = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    if (mode === "heredoc" || quoted) {
      if (c === "\\" && /[$`\\]/.test(text[i + 1] ?? "")) {
        push(parts, text[i + 1]!, true);
        i += 2;
        continue;
      }
      if (c === "\\" && text[i + 1] === "\n" && mode === "heredoc") {
        i += 2;
        continue;
      }
    } else if (c === "'") {
      const close = text.indexOf("'", i + 1);
      push(parts, text.slice(i + 1, close < 0 ? text.length : close), true);
      i = close < 0 ? text.length : close + 1;
      continue;
    } else if (c === '"') {
      let j = i + 1;
      let s = "";
      while (j < text.length && text[j] !== '"') s += text[j++];
      parts.push(...wordOf(s, "plain", true).parts);
      i = j + 1;
      continue;
    } else if (c === "\\") {
      push(parts, text[i + 1] ?? "", true);
      i += 2;
      continue;
    }
    if (c === "$") {
      const d = dollar(text, i, quoted || mode === "heredoc");
      if (d) {
        parts.push(d[0]);
        i = d[1];
        continue;
      }
    }
    if (c === "`") {
      const [part, end] = backquote(text, i, quoted || mode === "heredoc");
      parts.push(part);
      i = end;
      continue;
    }
    push(parts, c, quoted || mode === "heredoc");
    i++;
  }
  return { raw: text, parts };
}

class Lexer {
  i = 0;
  line = 1;
  private queue: Token[] = [];
  /** Heredocs waiting for their bodies, which start on the line after their `<<`. */
  private heredocs: { redirect: Redirect; delim: string; strip: boolean; quoted: boolean; line: number }[] = [];
  /** Set while reading [[ … ]]: && || < > ( ) ! are words there. */
  testMode = false;

  constructor(
    readonly text: string,
    readonly final: boolean,
  ) {}

  /** Bodies wanted by << redirects read so far; the parser registers each once its delimiter word is known. */
  wantHeredoc(redirect: Redirect, delim: Word, strip: boolean, line: number) {
    const quoted = delim.parts.some((p) => p.kind === "text" && p.quoted) || /['"\\]/.test(delim.raw);
    const plain = delim.parts.map((p) => (p.kind === "text" ? p.text : p.kind === "var" ? `$${p.name}` : "")).join("");
    this.heredocs.push({ redirect, delim: plain, strip, quoted, line });
  }

  /** Warnings bash prints for heredocs a script ended inside (wanted `EOF'). */
  warnings: string[] = [];

  peek(n = 0): Token {
    while (this.queue.length <= n) this.queue.push(this.scan());
    return this.queue[n]!;
  }

  next(): Token {
    const t = this.peek();
    this.queue.shift();
    return t;
  }

  /** Drops tokens read ahead in the wrong mode, so they are read again (entering or leaving [[ ]]). */
  rescan() {
    if (this.queue.length) {
      this.i = this.queue[0]!.start;
      this.line = this.queue[0]!.line;
      this.queue = [];
    }
  }

  private readBodies() {
    for (const h of this.heredocs.splice(0)) {
      const lines: string[] = [];
      for (;;) {
        if (this.i >= this.text.length) {
          if (!this.final) throw new Incomplete();
          this.warnings.push(`warning: here-document at line ${h.line} delimited by end-of-file (wanted \`${h.delim}')`);
          break;
        }
        const nl = this.text.indexOf("\n", this.i);
        const end = nl < 0 ? this.text.length : nl;
        let raw = this.text.slice(this.i, end);
        this.i = nl < 0 ? this.text.length : nl + 1;
        this.line++;
        if (h.strip) raw = raw.replace(/^\t+/, "");
        if (raw === h.delim) break;
        lines.push(raw);
      }
      const body = lines.length ? `${lines.join("\n")}\n` : "";
      h.redirect.body = body;
      if (!h.quoted) h.redirect.bodyWord = wordOf(body, "heredoc", true);
    }
  }

  private scan(): Token {
    const t = this.text;
    for (;;) {
      const c = t[this.i];
      if (c === undefined) {
        if (this.heredocs.length && !this.final) throw new Incomplete();
        if (this.heredocs.length) this.readBodies();
        return { type: "eof", start: this.i, end: this.i, line: this.line };
      }
      if (BLANK.test(c)) {
        this.i++;
        continue;
      }
      if (c === "\\" && t[this.i + 1] === "\n") {
        this.i += 2;
        this.line++;
        continue;
      }
      if (c === "\\" && this.i + 1 === t.length) {
        if (!this.final) throw new Incomplete();
        this.i++;
        continue;
      }
      if (c === "#") {
        const nl = t.indexOf("\n", this.i);
        this.i = nl < 0 ? t.length : nl;
        continue;
      }
      break;
    }
    const start = this.i;
    const line = this.line;
    if (t[start] === "\n") {
      this.i++;
      this.line++;
      this.readBodies();
      return { type: "newline", start, end: start + 1, line };
    }
    if (this.testMode) {
      const testOp = ["&&", "||", "=~", "<", ">", "(", ")", "!"].find((o) => t.startsWith(o, start) && (o === "!" ? /[ \t]/.test(t[start + 1] ?? " ") : true));
      if (testOp) {
        this.i += testOp.length;
        return { type: "word", word: { raw: testOp, parts: [{ kind: "text", text: testOp, quoted: false }] }, start, end: this.i, line };
      }
    }
    const atWordStart = start === 0 || /[ \t\n|&;<>()]/.test(t[start - 1]!);
    const ops: Op[] = ["2>&1", "1>&2", "2>>", "&>>", "<<<", "<<-", ";;", "&&", "||", ">>", "<<", "2>", ">&2", "&>", "1>", "|", ";", ">", "<", "&", "(", ")"] as unknown as Op[];
    const op = ops.find((o) => t.startsWith(o, start) && (!/^[12]/.test(o) || atWordStart));
    if (op) {
      this.i += op.length;
      const norm = (op as string) === "1>&2" ? ">&2" : (op as string) === "1>" ? ">" : op;
      return { type: "op", op: norm as Op, start, end: this.i, line };
    }
    const parts: WordPart[] = [];
    if (t[start] === "~" && (start + 1 === t.length || t[start + 1] === "/" || ENDS_WORD.test(t[start + 1]!))) {
      parts.push({ kind: "tilde" });
      this.i++;
    }
    while (this.i < t.length && !ENDS_WORD.test(t[this.i]!)) {
      const d = t[this.i]!;
      if (d === "'") {
        const close = t.indexOf("'", this.i + 1);
        if (close < 0) throw new Incomplete("'", line);
        push(parts, t.slice(this.i + 1, close), true);
        if (close === this.i + 1 && !parts.length) parts.push({ kind: "text", text: "", quoted: true });
        this.line += (t.slice(this.i, close).match(/\n/g) ?? []).length;
        this.i = close + 1;
      } else if (d === '"') {
        this.i++;
        const before = parts.length;
        while (t[this.i] !== '"') {
          if (this.i >= t.length) throw new Incomplete('"', line);
          const e = t[this.i]!;
          if (e === "\\" && /["\\$`\n]/.test(t[this.i + 1] ?? "")) {
            if (t[this.i + 1] !== "\n") push(parts, t[this.i + 1]!, true);
            else this.line++;
            this.i += 2;
            continue;
          }
          if (e === "$") {
            const dd = dollar(t, this.i, true);
            if (dd) {
              parts.push(dd[0]);
              this.i = dd[1];
              continue;
            }
          }
          if (e === "`") {
            const [part, end] = backquote(t, this.i, true);
            parts.push(part);
            this.i = end;
            continue;
          }
          if (e === "\n") this.line++;
          push(parts, e, true);
          this.i++;
        }
        if (parts.length === before) parts.push({ kind: "text", text: "", quoted: true });
        this.i++;
      } else if (d === "\\") {
        if (t[this.i + 1] === "\n") {
          this.i += 2;
          this.line++;
          continue;
        }
        if (this.i + 1 >= t.length) {
          if (!this.final) throw new Incomplete();
          this.i++;
          continue;
        }
        push(parts, t[this.i + 1]!, true);
        this.i += 2;
      } else if (d === "$") {
        const dd = dollar(t, this.i, false);
        if (dd) {
          parts.push(dd[0]);
          this.i = dd[1];
        } else {
          push(parts, d, false);
          this.i++;
        }
      } else if (d === "`") {
        const [part, end] = backquote(t, this.i, false);
        parts.push(part);
        this.i = end;
      } else {
        push(parts, d, false);
        this.i++;
      }
      // An assignment's (…) is an array, which this practice shell doesn't have: keep it in the word to report.
      if (t[this.i] === "(" && /^[A-Za-z_][A-Za-z0-9_]*\+?=$/.test(t.slice(start, this.i))) {
        const close = closeParen(t, this.i + 1);
        push(parts, t.slice(this.i, close + 1), false);
        this.i = close + 1;
      }
    }
    return { type: "word", word: { raw: t.slice(start, this.i), parts }, start, end: this.i, line };
  }

  /** Reads `(( … ))` at the cursor, which must be the first `(`. */
  arith(): Token {
    const start = this.i;
    const line = this.line;
    const close = closeParen(this.text, this.i + 2, 2);
    if (this.text[close - 1] !== ")") throw new SyntaxErr("(", line);
    this.i = close + 1;
    return { type: "arith", expr: this.text.slice(start + 2, close - 1), start, end: this.i, line };
  }
}

const isWord = (t: Token, raw?: string): t is Extract<Token, { type: "word" }> => t.type === "word" && (raw === undefined || (t.word.raw === raw && t.word.parts.every((p) => p.kind === "text" && !p.quoted)));
const tokenText = (t: Token) => (t.type === "word" ? t.word.raw : t.type === "op" ? t.op : t.type === "arith" ? "((" : "newline");

class Parser {
  constructor(readonly lx: Lexer) {}

  fail(t: Token): never {
    if (t.type === "eof") throw new Incomplete();
    throw new SyntaxErr(tokenText(t), t.line);
  }

  skipNewlines() {
    while (this.lx.peek().type === "newline") this.lx.next();
  }

  expectWord(raw: string) {
    this.skipNewlines();
    const t = this.lx.next();
    if (!isWord(t, raw)) this.fail(t);
  }

  /** A list of pipelines up to a closing word (fi, done, …) or the end; `top` lists run at the prompt or in a file. */
  list(top: boolean): Item[] {
    const items: Item[] = [];
    for (;;) {
      this.skipNewlines();
      const t = this.lx.peek();
      if (t.type === "eof") break;
      if (isWord(t) && CLOSERS.has(t.word.raw) && t.word.parts.every((p) => p.kind === "text" && !p.quoted)) {
        if (top) this.fail(t);
        break;
      }
      if (t.type === "op" && (t.op === ")" || t.op === ";;")) {
        if (top || t.op === ";;") this.fail(t);
        break;
      }
      items.push(...this.andOr());
      const sep = this.lx.peek();
      if (sep.type === "op" && sep.op === ";") {
        this.lx.next();
        items.at(-1)!.then = ";";
      } else if (sep.type === "op" && sep.op === "&") {
        throw new SyntaxErr("&", sep.line);
      } else if (sep.type === "newline") {
        this.lx.next();
        items.at(-1)!.then = "\n";
      } else if (sep.type !== "eof" && !(sep.type === "op" && sep.op === ")") && !(isWord(sep) && CLOSERS.has(sep.word.raw))) {
        this.fail(sep);
      }
    }
    return items;
  }

  /** A list that must hold at least one command, as an if's condition or a loop's body must. */
  body(): Item[] {
    const items = this.list(false);
    if (!items.length) this.fail(this.lx.peek());
    return items;
  }

  andOr(): Item[] {
    const items = [this.pipeline()];
    for (;;) {
      const t = this.lx.peek();
      if (t.type !== "op" || (t.op !== "&&" && t.op !== "||")) break;
      this.lx.next();
      items.at(-1)!.then = t.op;
      this.skipNewlines();
      items.push(this.pipeline());
    }
    return items;
  }

  pipeline(): Item {
    const first = this.lx.peek();
    let bang = false;
    if (isWord(first, "!")) {
      this.lx.next();
      bang = true;
    }
    const pipeline = [this.command()];
    for (;;) {
      const t = this.lx.peek();
      if (t.type !== "op" || t.op !== "|") break;
      this.lx.next();
      this.skipNewlines();
      pipeline.push(this.command());
    }
    return { pipeline, bang, line: first.line };
  }

  redirects(into: Redirect[]) {
    for (;;) {
      const t = this.lx.peek();
      if (t.type !== "op" || !REDIRECT_OPS.has(t.op)) return;
      this.lx.next();
      into.push(this.redirect(t.op as RedirectOp, t.line));
    }
  }

  redirect(op: RedirectOp, line: number): Redirect {
    if (op === "2>&1" || op === ">&2") return { op };
    const target = this.lx.next();
    if (target.type !== "word") {
      if (target.type === "eof") throw new SyntaxErr("newline", target.line);
      this.fail(target);
    }
    const r: Redirect = { op, target: target.word };
    if (op === "<<" || op === "<<-") this.lx.wantHeredoc(r, target.word, op === "<<-", line);
    return r;
  }

  command(): Command {
    const t = this.lx.peek();
    if (t.type === "eof") throw new Incomplete();
    if (t.type === "op" && t.op === "(") {
      // (( at the start of a command is arithmetic, unless it closes as two subshells.
      if (this.lx.text[t.start + 1] === "(") {
        this.lx.rescan();
        this.lx.i = t.start;
        const a = this.lx.arith();
        return this.withRedirects({ kind: "arith", expr: a.type === "arith" ? a.expr : "", redirects: [], line: t.line });
      }
      this.lx.next();
      const body = this.list(false);
      const close = this.lx.next();
      if (close.type !== "op" || close.op !== ")") this.fail(close);
      if (!body.length) throw new SyntaxErr(")", close.line);
      return this.withRedirects({ kind: "subshell", body, redirects: [], line: t.line });
    }
    if (t.type === "op" && !REDIRECT_OPS.has(t.op)) this.fail(t);
    if (isWord(t)) {
      const raw = t.word.raw;
      if (RESERVED.has(raw)) {
        switch (raw) {
          case "if":
            return this.ifCommand();
          case "for":
          case "select":
            return this.forCommand();
          case "while":
          case "until":
            return this.whileCommand(raw);
          case "{": {
            this.lx.next();
            const body = this.body();
            this.expectWord("}");
            return this.withRedirects({ kind: "group", body, redirects: [], line: t.line });
          }
          case "[[":
            return this.testCommand();
          case "case":
            return this.caseCommand();
          case "function":
            return this.functionCommand();
          case "!":
            break;
          default:
            this.fail(t);
        }
      }
      const second = this.lx.peek(1);
      if (IS_NAME.test(raw) && second.type === "op" && second.op === "(") {
        const third = this.lx.peek(2);
        if (third.type === "op" && third.op === ")") {
          this.lx.next();
          this.lx.next();
          this.lx.next();
          return this.functionBody(raw, t.start, t.line);
        }
      }
    }
    return this.simple();
  }

  withRedirects<C extends Command>(c: C): C {
    this.redirects(c.redirects);
    return c;
  }

  simple(): Simple {
    const first = this.lx.peek();
    const s: Simple = { kind: "simple", assigns: [], words: [], redirects: [], start: first.start, end: first.start, line: first.line };
    for (;;) {
      const t = this.lx.peek();
      if (t.type === "op" && REDIRECT_OPS.has(t.op)) {
        this.lx.next();
        s.redirects.push(this.redirect(t.op as RedirectOp, t.line));
        s.end = this.lx.i;
        continue;
      }
      if (t.type !== "word") break;
      this.lx.next();
      const assign = !s.words.length ? asAssign(t.word) : null;
      if (assign) s.assigns.push(assign);
      else s.words.push(t.word);
      s.end = t.end;
    }
    if (!s.words.length && !s.assigns.length && !s.redirects.length) this.fail(this.lx.peek());
    return s;
  }

  ifCommand(): Command {
    const line = this.lx.next().line;
    const branches: { cond: Item[]; body: Item[] }[] = [];
    let otherwise: Item[] | undefined;
    const cond = this.body();
    this.expectWord("then");
    branches.push({ cond, body: this.body() });
    for (;;) {
      this.skipNewlines();
      const t = this.lx.next();
      if (isWord(t, "elif")) {
        const c = this.body();
        this.expectWord("then");
        branches.push({ cond: c, body: this.body() });
      } else if (isWord(t, "else")) {
        otherwise = this.body();
        this.expectWord("fi");
        break;
      } else if (isWord(t, "fi")) break;
      else this.fail(t);
    }
    return this.withRedirects({ kind: "if", branches, otherwise, redirects: [], line });
  }

  forCommand(): Command {
    const kw = this.lx.next();
    const open = this.lx.peek();
    if (isWord(kw, "for") && open.type === "op" && open.op === "(" && this.lx.text[open.start + 1] === "(") {
      // for ((init; cond; step)): three arithmetic expressions.
      this.lx.rescan();
      this.lx.i = open.start;
      const a = this.lx.arith();
      const parts = a.type === "arith" ? a.expr.split(";") : [];
      if (parts.length !== 3) throw new SyntaxErr("((", open.line);
      const t = this.lx.peek();
      if (t.type === "op" && t.op === ";") this.lx.next();
      this.skipNewlines();
      this.expectWord("do");
      const body = this.body();
      this.expectWord("done");
      return this.withRedirects({ kind: "cfor", init: parts[0]!, cond: parts[1]!, step: parts[2]!, body, redirects: [], line: kw.line });
    }
    const name = this.lx.next();
    if (!isWord(name) || !IS_NAME.test(name.word.raw)) this.fail(name);
    if (kw.type === "word" && kw.word.raw === "select") return this.unsupportedUntil("select", "done", kw.line);
    let words: Word[] | null = null;
    let t = this.lx.peek();
    if (t.type === "op" && t.op === ";") {
      this.lx.next();
    }
    this.skipNewlines();
    t = this.lx.peek();
    if (isWord(t, "in")) {
      this.lx.next();
      words = [];
      for (;;) {
        const w = this.lx.peek();
        if (w.type !== "word") break;
        this.lx.next();
        words.push(w.word);
      }
      const sep = this.lx.next();
      if (!(sep.type === "op" && sep.op === ";") && sep.type !== "newline") this.fail(sep);
    }
    this.expectWord("do");
    const body = this.body();
    this.expectWord("done");
    return this.withRedirects({ kind: "for", name: name.word.raw, words, body, redirects: [], line: kw.line });
  }

  whileCommand(kind: "while" | "until"): Command {
    const line = this.lx.next().line;
    const cond = this.body();
    this.expectWord("do");
    const body = this.body();
    this.expectWord("done");
    return this.withRedirects({ kind, cond, body, redirects: [], line });
  }

  testCommand(): Command {
    const open = this.lx.next();
    this.lx.rescan();
    this.lx.testMode = true;
    const words: Word[] = [];
    try {
      for (;;) {
        const t = this.lx.next();
        if (t.type === "eof") throw new Incomplete();
        if (t.type === "newline") throw new SyntaxErr("newline", t.line);
        if (t.type !== "word") this.fail(t);
        if (t.word.raw === "]]") break;
        words.push(t.word);
      }
    } finally {
      this.lx.testMode = false;
      this.lx.rescan();
    }
    return this.withRedirects({ kind: "test", words, redirects: [], line: open.line });
  }

  /** case … esac: read to its esac so the input parses, then report it as something this shell lacks. */
  caseCommand(): Command {
    const line = this.lx.peek().line;
    return this.unsupportedUntil("case … esac", "esac", line, "case");
  }

  unsupportedUntil(feature: string, end: string, line: number, nest?: string): Command {
    let depth = 1;
    if (nest) this.lx.next();
    for (;;) {
      const t = this.lx.next();
      if (t.type === "eof") throw new Incomplete();
      if (nest && isWord(t, nest)) depth++;
      if (isWord(t, end) && --depth === 0) break;
    }
    return this.withRedirects({ kind: "unsupported", feature, redirects: [], line });
  }

  functionCommand(): Command {
    const kw = this.lx.next();
    const name = this.lx.next();
    if (!isWord(name)) this.fail(name);
    const open = this.lx.peek();
    if (open.type === "op" && open.op === "(") {
      this.lx.next();
      const close = this.lx.next();
      if (close.type !== "op" || close.op !== ")") this.fail(close);
    }
    return this.functionBody(name.word.raw, kw.start, kw.line);
  }

  functionBody(name: string, start: number, line: number): Command {
    this.skipNewlines();
    const t = this.lx.peek();
    if (t.type === "eof") throw new Incomplete();
    if (!(isWord(t) && ["{", "if", "for", "while", "until", "[["].includes(t.word.raw)) && !(t.type === "op" && t.op === "(")) this.fail(t);
    const body = this.command();
    return { kind: "function", name, body, text: this.lx.text.slice(start, this.lx.i), redirects: [], line };
  }
}

const REDIRECT_OPS = new Set<Op>([">", ">>", "<", "2>", "2>>", "2>&1", ">&2", "&>", "&>>", "<<", "<<-", "<<<"]);

/** A word that sets a variable (`NAME=value`, `NAME+=value`); `~` right after the `=` is the home folder. */
function asAssign(word: Word): Assign | null {
  const first = word.parts[0];
  if (!first || first.kind !== "text" || first.quoted) return null;
  const m = /^([A-Za-z_][A-Za-z0-9_]*)(\+?)=/.exec(first.text);
  if (!m) return null;
  const rest = first.text.slice(m[0].length);
  const parts: WordPart[] = [];
  if (rest.startsWith("~") && (rest.length === 1 || rest[1] === "/" || rest[1] === ":")) {
    parts.push({ kind: "tilde" });
    if (rest.length > 1) parts.push({ kind: "text", text: rest.slice(1), quoted: false });
  } else if (rest) parts.push({ kind: "text", text: rest, quoted: false });
  parts.push(...word.parts.slice(1));
  return { name: m[1]!, append: m[2] === "+", value: { raw: word.raw.slice(m[0].length), parts } };
}

/**
 * Reads input into pipelines joined by `&&`, `||`, `;` and newlines. `final` says nothing more will come (a script
 * file, a -c line): then running out part-way is bash's "unexpected end of file" rather than a request for more.
 */
export function parseScript(text: string, final = false): ParseResult & { warnings?: string[] } {
  const lx = new Lexer(text, final);
  try {
    const items = new Parser(lx).list(true);
    return { ok: true, items, ...(lx.warnings.length ? { warnings: lx.warnings } : {}) };
  } catch (e) {
    const lines = text.split("\n");
    if (e instanceof Incomplete) {
      const message = e.quote ? `unexpected EOF while looking for matching \`${e.quote}'` : "syntax error: unexpected end of file";
      return { ok: false, message, incomplete: !final, line: e.quote ? (e.at ?? Math.min(lx.line, lines.length)) : lines.length + (text.endsWith("\n") ? 0 : 1) };
    }
    if (e instanceof SyntaxErr) {
      if (e.token === "&") return { ok: false, message: "this practice shell can't run commands in the background (&)", incomplete: false, line: e.line };
      return { ok: false, message: `syntax error near unexpected token \`${e.token}'`, incomplete: false, line: e.line, text: lines[e.line - 1] ?? "" };
    }
    throw e;
  }
}

/** One command line, as typed at the prompt: errors carry bash's prefix. */
export function parseLine(line: string): { ok: true; items: Item[] } | { ok: false; message: string; incomplete: boolean } {
  const r = parseScript(line);
  if (r.ok) return { ok: true, items: r.items };
  return { ok: false, message: `bash: ${r.message}`, incomplete: r.incomplete };
}

/** Every simple command in a list, in order, for the breakdown card and checks that look inside. */
export function simples(items: Item[]): Simple[] {
  const out: Simple[] = [];
  const walk = (list: Item[]) => list.forEach((i) => i.pipeline.forEach(cmd));
  const cmd = (c: Command) => {
    if (c.kind === "simple") out.push(c);
    else if (c.kind === "if") {
      for (const b of c.branches) {
        walk(b.cond);
        walk(b.body);
      }
      if (c.otherwise) walk(c.otherwise);
    } else if (c.kind === "for" || c.kind === "cfor") walk(c.body);
    else if (c.kind === "while" || c.kind === "until") {
      walk(c.cond);
      walk(c.body);
    } else if (c.kind === "group" || c.kind === "subshell") walk(c.body);
    else if (c.kind === "function") cmd(c.body);
  };
  walk(items);
  return out;
}
