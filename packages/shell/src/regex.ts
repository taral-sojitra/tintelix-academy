/**
 * grep's patterns, compiled to JavaScript regular expressions: GNU's basic syntax (where ( | + ? { are plain and their
 * backslashed forms special) by default, the extended syntax with -E, fixed strings with -F. A bad pattern gives
 * GNU's own message instead of JavaScript's.
 */

export interface GrepOptions {
  extended: boolean;
  fixed: boolean;
  ignoreCase: boolean;
  word: boolean;
  line: boolean;
}

const CLASSES: Record<string, string> = {
  alpha: "A-Za-z",
  digit: "0-9",
  alnum: "A-Za-z0-9",
  upper: "A-Z",
  lower: "a-z",
  space: " \\t\\n\\r\\f\\v",
  blank: " \\t",
  punct: "!-\\/:-@\\[-`{-~",
  xdigit: "0-9A-Fa-f",
  cntrl: "\\x00-\\x1f\\x7f",
  print: " -~",
  graph: "!-~",
};
const escapeRe = (s: string) => s.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");

class Bad extends Error {}

/** A POSIX bracket expression from `i` (the `[`) as a JavaScript class, and where it ends. */
function bracket(p: string, i: number): [string, number] {
  let j = i + 1;
  let out = "";
  if (p[j] === "^") {
    out += "^";
    j++;
  }
  // GNU's dfa refuses [:digit:] written without the outer brackets, which would match the letters d, i, g, t and :.
  const inside = /^:[^\]]*\]/.exec(p.slice(j))?.[0].slice(0, -1);
  if (inside && inside.length > 2 && inside.endsWith(":") && /[^:]/.test(inside)) throw new Bad("character class syntax is [[:space:]], not [:space:]");
  let first = true;
  while (j < p.length && (p[j] !== "]" || first)) {
    first = false;
    if (p.startsWith("[:", j)) {
      const close = p.indexOf(":]", j + 2);
      if (close < 0) throw new Bad("Unmatched [, [^, [:, [., or [=");
      const cls = CLASSES[p.slice(j + 2, close)];
      if (cls === undefined) throw new Bad("Invalid character class name");
      out += cls;
      j = close + 2;
      continue;
    }
    // Inside brackets a backslash is an ordinary character.
    const c = p[j]!;
    if (p[j + 1] === "-" && p[j + 2] !== undefined && p[j + 2] !== "]") {
      out += `${escapeRe(c)}-${escapeRe(p[j + 2]!)}`;
      j += 3;
    } else {
      out += escapeRe(c);
      j++;
    }
  }
  if (j >= p.length) throw new Bad(i === p.length - 1 ? "Invalid regular expression" : "Unmatched [, [^, [:, [., or [=");
  return [`[${out}]`, j + 1];
}

/** A {m,n} interval's inside as JavaScript's, or null when it isn't one. */
function interval(body: string): string | null {
  const m = /^(\d*)(,(\d*))?$/.exec(body);
  if (!m || (m[1] === "" && m[2] === undefined)) return null;
  const lo = m[1] === "" ? 0 : Number(m[1]);
  if (m[3] !== undefined && m[3] !== "" && Number(m[3]) < lo) throw new Bad("Invalid content of \\{\\}");
  return m[2] === undefined ? `{${lo}}` : `{${lo},${m[3] ?? ""}}`;
}

/** One pattern in GNU's basic or extended syntax as a JavaScript regular expression's source. */
function translate(p: string, ere: boolean): { source: string; warning?: string } {
  let out = "";
  let warning: string | undefined;
  let depth = 0;
  // Where a * is plain and a ^ is an anchor: at the start, after a group opens or after an alternation.
  let start = true;
  for (let i = 0; i < p.length; ) {
    const c = p[i]!;
    const wasStart: boolean = start;
    start = false;
    if (c === "\\") {
      if (i + 1 >= p.length) throw new Bad("Trailing backslash");
      const d = p[i + 1]!;
      i += 2;
      if (!ere && d === "(") {
        out += "(";
        depth++;
        start = true;
      } else if (!ere && d === ")") {
        if (!depth) throw new Bad("Unmatched ) or \\)");
        out += ")";
        depth--;
      } else if (!ere && d === "|") {
        out += "|";
        start = true;
      } else if (!ere && (d === "+" || d === "?")) out += d;
      else if (!ere && d === "{") {
        const close = p.indexOf("\\}", i);
        if (close < 0) throw new Bad("Unmatched \\{");
        const iv = interval(p.slice(i, close));
        if (iv === null) throw new Bad("Invalid content of \\{\\}");
        out += iv;
        i = close + 2;
      } else if (d === "<") out += "\\b(?=\\w)";
      else if (d === ">") out += "\\b(?<=\\w)";
      else if ("bBwWsS".includes(d)) out += `\\${d}`;
      else if (/[1-9]/.test(d)) out += `\\${d}`;
      else if (d === "`") out += "^";
      else if (d === "'") out += "$";
      else out += escapeRe(d);
      continue;
    }
    if (c === "[") {
      const [cls, end] = bracket(p, i);
      out += cls;
      i = end;
      continue;
    }
    i++;
    if (c === "^") {
      out += wasStart ? "^" : "\\^";
      start = wasStart;
    } else if (c === "$") out += i === p.length || (ere ? p[i] === "|" || p[i] === ")" : p.startsWith("\\)", i) || p.startsWith("\\|", i)) ? "$" : "\\$";
    else if (c === "*") {
      if (wasStart) {
        if (ere && !warning) warning = "warning: * at start of expression";
        out += "\\*";
      } else out += "*";
    } else if (c === ".") out += ".";
    else if (ere && c === "(") {
      out += "(";
      depth++;
      start = true;
    } else if (ere && c === ")") {
      if (depth) {
        out += ")";
        depth--;
      } else out += "\\)";
    } else if (ere && c === "|") {
      out += "|";
      start = true;
    } else if (ere && (c === "+" || c === "?")) out += wasStart ? escapeRe(c) : c;
    else if (ere && c === "{") {
      const close = p.indexOf("}", i);
      const iv = close < 0 || wasStart ? null : interval(p.slice(i, close));
      if (iv === null) out += "\\{";
      else {
        out += iv;
        i = close + 1;
      }
    } else out += escapeRe(c);
  }
  if (depth) throw new Bad("Unmatched ( or \\(");
  return { source: out, ...(warning ? { warning } : {}) };
}

/**
 * Patterns (any one may match) as one global regular expression, or GNU's message for a bad one. A warning GNU
 * prints but carries on after (a leading * in -E) comes back beside the expression.
 */
export function compileGrep(patterns: string[], o: GrepOptions): RegExp | string {
  return compileGrepWithWarning(patterns, o).re;
}

export function compileGrepWithWarning(patterns: string[], o: GrepOptions): { re: RegExp | string; warning?: string } {
  let warning: string | undefined;
  const sources: string[] = [];
  try {
    for (const p of patterns) {
      if (o.fixed) sources.push(escapeRe(p));
      else {
        const t = translate(p, o.extended);
        warning ??= t.warning;
        sources.push(t.source);
      }
    }
  } catch (e) {
    if (e instanceof Bad) return { re: e.message };
    throw e;
  }
  let body = sources.length === 1 ? sources[0]! : sources.map((s) => `(?:${s})`).join("|");
  if (o.word) body = `(?<![A-Za-z0-9_])(?:${body})(?![A-Za-z0-9_])`;
  if (o.line) body = `^(?:${body})$`;
  try {
    return { re: new RegExp(body, o.ignoreCase ? "gi" : "g"), ...(warning ? { warning } : {}) };
  } catch {
    return { re: "Invalid regular expression" };
  }
}
