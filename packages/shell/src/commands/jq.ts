/**
 * jq, once it's installed: a working subset of jq 1.7.1 (Ubuntu's build, which calls itself jq-1.7). Filters: . .a
 * .a.b ."a" .["a"] .[n] .[] | , [ ] keys length type select() map() has() not, and/or, comparisons and literals; -r and
 * -c. Output is laid out as jq lays it out (2-space indent, numbers as they were written); errors and exit codes
 * (2 a file, 3 a filter, 5 the data) are jq's.
 */
import type { Command, CommandContext } from "./types";

/** A JSON value; numbers keep the text they were written with, as jq 1.7 prints them unchanged. */
type J = null | boolean | { num: number; text: string } | string | J[] | { obj: Map<string, J> };

class DataError extends Error {}
class FilterError extends Error {}

const isNum = (v: J): v is { num: number; text: string } => typeof v === "object" && v !== null && "num" in v;
const isObj = (v: J): v is { obj: Map<string, J> } => typeof v === "object" && v !== null && "obj" in v;
const num = (n: number): J => ({ num: n, text: String(n) });

function typeName(v: J): string {
  if (v === null) return "null";
  if (typeof v === "boolean") return "boolean";
  if (typeof v === "string") return "string";
  if (Array.isArray(v)) return "array";
  if (isNum(v)) return "number";
  return "object";
}

/** How jq shows a value in an error: its type and a short form of it. */
function brief(v: J): string {
  const s = print(v, true);
  return `${typeName(v)} (${s.length > 11 ? `${s.slice(0, 10)}...` : s})`;
}

// ---- JSON in and out ----------------------------------------------------------------------------------------------

/** Parses every JSON value in the text, one after another, as jq reads its input. */
function parseAll(text: string): J[] {
  let i = 0;
  let line = 1;
  let col = 0;
  const out: J[] = [];
  const fail = (what: string): never => {
    throw new DataError(`jq: parse error: ${what} at line ${line}, column ${col}`);
  };
  const ws = () => {
    while (i < text.length && /\s/.test(text[i]!)) {
      if (text[i] === "\n") {
        line++;
        col = 0;
      } else col++;
      i++;
    }
  };
  const step = (n = 1) => {
    i += n;
    col += n;
  };
  const value = (): J => {
    ws();
    const c = text[i];
    if (c === "{") {
      step();
      const obj = new Map<string, J>();
      ws();
      if (text[i] === "}") {
        step();
        return { obj };
      }
      for (;;) {
        ws();
        if (text[i] !== '"') fail("Object keys must be strings");
        const k = str();
        ws();
        if (text[i] !== ":") fail("Objects must consist of key:value pairs");
        step();
        obj.set(k, value());
        ws();
        if (text[i] === ",") {
          step();
          continue;
        }
        if (text[i] === "}") {
          step();
          return { obj };
        }
        fail("Expected separator between values");
      }
    }
    if (c === "[") {
      step();
      const arr: J[] = [];
      ws();
      if (text[i] === "]") {
        step();
        return arr;
      }
      for (;;) {
        arr.push(value());
        ws();
        if (text[i] === ",") {
          step();
          continue;
        }
        if (text[i] === "]") {
          step();
          return arr;
        }
        fail("Expected separator between values");
      }
    }
    if (c === '"') return str();
    const lit = /^(-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?|true|false|null)/.exec(text.slice(i));
    if (lit && !/[A-Za-z0-9_]/.test(text[i + lit[0].length] ?? "")) {
      step(lit[0].length);
      return lit[0] === "true" ? true : lit[0] === "false" ? false : lit[0] === "null" ? null : { num: Number(lit[0]), text: lit[0] };
    }
    // jq reads a bare word as far as it goes before complaining about it.
    const word = /^[^\s,:{}[\]"]+/.exec(text.slice(i))?.[0] ?? c ?? "";
    // jq's scanner has read the character after the word too when it reports the column.
    step(word.length + (/\s/.test(text[i + word.length] ?? "") ? 1 : 0));
    return fail(word ? "Invalid numeric literal" : "Unfinished JSON term");
  };
  const str = (): string => {
    step();
    let s = "";
    while (i < text.length && text[i] !== '"') {
      if (text[i] === "\\") {
        const e = text[i + 1]!;
        const map: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", "/": "/", "\\": "\\", '"': '"' };
        if (e === "u") {
          s += String.fromCharCode(parseInt(text.slice(i + 2, i + 6), 16));
          step(6);
          continue;
        }
        s += map[e] ?? e;
        step(2);
        continue;
      }
      s += text[i];
      step();
    }
    if (i >= text.length) fail("Unfinished string");
    step();
    return s;
  };
  for (;;) {
    ws();
    if (i >= text.length) break;
    out.push(value());
  }
  return out;
}

/** A string as JSON writes it: quotes and backslashes escaped, control characters as \n \t or \u00XX. */
function escape(s: string): string {
  const map: Record<string, string> = { "\\": "\\\\", '"': '\\"', "\n": "\\n", "\t": "\\t", "\r": "\\r", "\b": "\\b", "\f": "\\f" };
  let out = '"';
  for (const c of s) {
    const code = c.charCodeAt(0);
    out += map[c] ?? (code < 0x20 || code === 0x7f ? `\\u${code.toString(16).padStart(4, "0")}` : c);
  }
  return `${out}"`;
}

/** A value as jq prints it: pretty with 2-space indents, or on one line with -c. */
function print(v: J, compact: boolean, indent = ""): string {
  if (v === null) return "null";
  if (typeof v === "boolean") return String(v);
  if (typeof v === "string") return escape(v);
  if (isNum(v)) return v.text;
  const inner = `${indent}  `;
  if (Array.isArray(v)) {
    if (!v.length) return "[]";
    if (compact) return `[${v.map((x) => print(x, true)).join(",")}]`;
    return `[\n${v.map((x) => inner + print(x, false, inner)).join(",\n")}\n${indent}]`;
  }
  if (!v.obj.size) return "{}";
  const entries = [...v.obj];
  if (compact) return `{${entries.map(([k, x]) => `${escape(k)}:${print(x, true)}`).join(",")}}`;
  return `{\n${entries.map(([k, x]) => `${inner}${escape(k)}: ${print(x, false, inner)}`).join(",\n")}\n${indent}}`;
}

// ---- filters ------------------------------------------------------------------------------------------------------

type F = (input: J) => J[];

const truthy = (v: J) => v !== null && v !== false;
function compare(a: J, b: J): number {
  const order = ["null", "boolean", "number", "string", "array", "object"];
  const [ta, tb] = [typeName(a), typeName(b)];
  if (ta !== tb) return order.indexOf(ta) - order.indexOf(tb);
  if (isNum(a) && isNum(b)) return a.num - b.num;
  if (typeof a === "string" && typeof b === "string") return a < b ? -1 : a > b ? 1 : 0;
  if (typeof a === "boolean") return Number(a) - Number(b);
  return print(a, true) < print(b, true) ? -1 : print(a, true) > print(b, true) ? 1 : 0;
}

function index(v: J, key: J): J {
  if (v === null) return null;
  if (typeof key === "string") {
    if (isObj(v)) return v.obj.get(key) ?? null;
    throw new DataError(`Cannot index ${typeName(v)} with string ${escape(key)}`);
  }
  if (isNum(key)) {
    if (Array.isArray(v)) {
      const k = key.num < 0 ? v.length + key.num : key.num;
      return v[Math.trunc(k)] ?? null;
    }
    throw new DataError(`Cannot index ${typeName(v)} with number`);
  }
  throw new DataError(`Cannot index ${typeName(v)} with ${typeName(key)}`);
}

function iterate(v: J): J[] {
  if (Array.isArray(v)) return v;
  if (isObj(v)) return [...v.obj.values()];
  throw new DataError(`Cannot iterate over ${brief(v)}`);
}

/** Parses a jq program into a filter; throws a FilterError for what this jq can't read. */
function compile(src: string): F {
  let i = 0;
  const ws = () => {
    while (/\s/.test(src[i] ?? "")) i++;
  };
  const eat = (s: string) => {
    ws();
    if (src.startsWith(s, i)) {
      i += s.length;
      return true;
    }
    return false;
  };
  const syntax = (): never => {
    throw new FilterError(i >= src.length ? "syntax error, unexpected end of file" : `syntax error, unexpected INVALID_CHARACTER`);
  };

  const pipe = (): F => {
    let f = comma();
    while (eat("|")) {
      const g = comma();
      const prev = f;
      f = (x) => prev(x).flatMap(g);
    }
    return f;
  };
  const comma = (): F => {
    const parts = [logic()];
    for (;;) {
      ws();
      if (src[i] === "," ) {
        i++;
        parts.push(logic());
      } else break;
    }
    return parts.length === 1 ? parts[0]! : (x) => parts.flatMap((p) => p(x));
  };
  const logic = (): F => {
    let f = comparison();
    for (;;) {
      ws();
      const m = /^(and|or)\b/.exec(src.slice(i));
      if (!m) break;
      i += m[0].length;
      const g = comparison();
      const prev = f;
      const op = m[1];
      f = (x) => prev(x).flatMap((a) => (op === "and" && !truthy(a) ? [false] : op === "or" && truthy(a) ? [true] : g(x).map((b) => truthy(b))));
    }
    return f;
  };
  const comparison = (): F => {
    const left = postfix();
    ws();
    const m = /^(==|!=|<=|>=|<|>)/.exec(src.slice(i));
    if (!m) return left;
    i += m[0].length;
    const right = postfix();
    const op = m[1]!;
    return (x) =>
      left(x).flatMap((a) =>
        right(x).map((b) => {
          const c = compare(a, b);
          return op === "==" ? c === 0 : op === "!=" ? c !== 0 : op === "<" ? c < 0 : op === "<=" ? c <= 0 : op === ">" ? c > 0 : c >= 0;
        }),
      );
  };
  const postfix = (): F => {
    let f = primary();
    for (;;) {
      ws();
      if (src[i] === "." && /[A-Za-z_"]/.test(src[i + 1] ?? "")) {
        i++;
        const key = name();
        const prev = f;
        f = (x) => prev(x).map((v) => index(v, key));
      } else if (src[i] === "[") {
        f = bracket(f);
      } else if (src[i] === "?") {
        i++;
        const prev = f;
        f = (x) => {
          try {
            return prev(x);
          } catch {
            return [];
          }
        };
      } else break;
    }
    return f;
  };
  const name = (): string => {
    if (src[i] === '"') {
      const close = src.indexOf('"', i + 1);
      if (close < 0) syntax();
      const k = src.slice(i + 1, close);
      i = close + 1;
      return k;
    }
    const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
    if (!m) return syntax();
    i += m[0].length;
    return m[0];
  };
  /** A [ ] after a term: [] iterates, [n] or ["k"] indexes. */
  const bracket = (f: F): F => {
    i++;
    ws();
    if (src[i] === "]") {
      i++;
      return (x) => f(x).flatMap(iterate);
    }
    const key = pipe();
    if (!eat("]")) syntax();
    return (x) => f(x).flatMap((v) => key(x).map((k) => index(v, k)));
  };
  const primary = (): F => {
    ws();
    const c = src[i];
    if (c === undefined) return syntax();
    if (c === "." && src[i + 1] === ".") return unsupported("..");
    if (c === ".") {
      i++;
      if (/[A-Za-z_"]/.test(src[i] ?? "")) {
        const key = name();
        return (x) => [index(x, key)];
      }
      if (src[i] === "[") return bracket((x) => [x]);
      return (x) => [x];
    }
    if (c === "(") {
      i++;
      const f = pipe();
      if (!eat(")")) syntax();
      return f;
    }
    if (c === "[") {
      i++;
      ws();
      if (src[i] === "]") {
        i++;
        return () => [[]];
      }
      const f = pipe();
      if (!eat("]")) syntax();
      return (x) => [f(x)];
    }
    if (c === '"') {
      let j = i + 1;
      let s = "";
      while (j < src.length && src[j] !== '"') {
        if (src[j] === "\\") {
          s += { n: "\n", t: "\t" }[src[j + 1] as "n" | "t"] ?? src[j + 1];
          j += 2;
        } else s += src[j++];
      }
      if (j >= src.length) syntax();
      i = j + 1;
      return () => [s];
    }
    const n = /^-?\d+(\.\d+)?/.exec(src.slice(i));
    if (n) {
      i += n[0].length;
      return () => [{ num: Number(n[0]), text: n[0] }];
    }
    const word = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i))?.[0];
    if (!word) return syntax();
    i += word.length;
    switch (word) {
      case "true":
        return () => [true];
      case "false":
        return () => [false];
      case "null":
        return () => [null];
      case "not":
        return (x) => [!truthy(x)];
      case "length":
        return (x) => {
          if (x === null) return [num(0)];
          if (typeof x === "string") return [num([...x].length)];
          if (Array.isArray(x)) return [num(x.length)];
          if (isObj(x)) return [num(x.obj.size)];
          if (isNum(x)) return [num(Math.abs(x.num))];
          throw new DataError(`${brief(x)} has no length`);
        };
      case "keys":
        return (x) => {
          if (isObj(x)) return [[...x.obj.keys()].sort()];
          if (Array.isArray(x)) return [x.map((_, k) => num(k))];
          throw new DataError(`${brief(x)} has no keys`);
        };
      case "type":
        return (x) => [typeName(x)];
      case "select":
      case "map":
      case "has": {
        if (!eat("(")) syntax();
        const arg = pipe();
        if (!eat(")")) syntax();
        if (word === "select") return (x) => (arg(x).some(truthy) ? [x] : []);
        if (word === "map") return (x) => [iterate(x).flatMap(arg)];
        return (x) =>
          arg(x).map((k) => {
            if (isObj(x) && typeof k === "string") return x.obj.has(k);
            if (Array.isArray(x) && isNum(k)) return k.num >= 0 && k.num < x.length;
            throw new DataError(`Cannot check whether ${typeName(x)} has a ${typeName(k)} key`);
          });
      }
    }
    return unsupported(word);
  };
  const unsupported = (what: string): never => {
    throw new FilterError(`unsupported:${what}`);
  };

  const f = pipe();
  ws();
  if (i < src.length) syntax();
  return f;
}

const jq: Command = {
  name: "jq",
  summary: "picks and reshapes JSON: jq .version package.json",
  spec: {
    flags: { r: "print strings without quotes", c: "print each result on one line", n: "start from null, reading no input", S: "sort object keys", M: "no colour (the default here)", C: "colour (shown plain here)" },
    long: { "raw-output": "r", "compact-output": "c", "null-input": "n", "sort-keys": "S", "monochrome-output": "M", "color-output": "C", version: "version" },
    operand: { label: "filter", note: (w) => (w.startsWith(".") || w.includes("|") ? "the filter: what to pick out of the JSON" : "a JSON file to read") },
  },
  run(ctx: CommandContext, flags, operands) {
    if (flags.has("version")) {
      ctx.out("jq-1.7\n");
      return 0;
    }
    const [program, ...files] = operands;
    if (program === undefined) {
      ctx.err("Usage:\tjq [OPTIONS] FILTER [FILES...]\n\tjq [OPTIONS] --args FILTER [ARGUMENTS...]\n\tjq [OPTIONS] --jsonargs FILTER [JSON_VALUES...]\n\njq is a tool for processing JSON inputs, applying the given filter to\nits JSON text inputs and producing the filter's results as JSON on\nstandard output.\n\nThe simplest filter is ., which copies jq's input to its output\nunmodified except for formatting. For listing all options, use\njq --help.\n");
      return 2;
    }
    let filter: F;
    try {
      filter = compile(program);
    } catch (e) {
      if (!(e instanceof FilterError)) throw e;
      if (e.message.startsWith("unsupported:")) {
        ctx.err(`jq: error: ${e.message.slice(12)}/0 is not defined at <top-level>, line 1:\n${program}\njq: 1 compile error\n`);
        ctx.note("This practice jq knows . .key .[] .[n] | , [ ] keys length type select() map() has() not, and, or and comparisons.");
        return 3;
      }
      ctx.err(`jq: error: ${e.message} (Unix shell quoting issues?) at <top-level>, line 1:\n${program}\njq: 1 compile error\n`);
      return 3;
    }
    const sh = ctx.shell;
    const inputs: { name: string; text: string }[] = [];
    if (flags.has("n")) inputs.push({ name: "<unknown>", text: "null" });
    else if (!files.length) {
      const text = ctx.stdin;
      if (text === null) {
        ctx.note("jq is waiting for JSON typed at the terminal, which this practice shell can't give it. Name a file (jq . file.json) or pipe JSON in.");
        return 0;
      }
      inputs.push({ name: "<stdin>", text });
    } else
      for (const f of files) {
        const read = sh.fs.read(sh.resolve(f), sh.who());
        if (!read.ok) {
          ctx.err(`jq: error: Could not open file ${f}: ${read.error.code === "EACCES" ? "Permission denied" : read.error.code === "EISDIR" ? "Is a directory" : "No such file or directory"}\n`);
          return 2;
        }
        inputs.push({ name: f, text: read.content });
      }
    let status = 0;
    for (const input of inputs) {
      let values: J[];
      try {
        values = parseAll(input.text);
      } catch (e) {
        if (!(e instanceof DataError)) throw e;
        ctx.err(`${e.message}\n`);
        return 5;
      }
      const lines = (input.text.match(/\n/g) ?? []).length;
      for (const v of values) {
        try {
          for (const r of filter(v)) {
            const sorted = flags.has("S") ? sortKeys(r) : r;
            ctx.out(`${flags.has("r") && typeof sorted === "string" ? sorted : print(sorted, flags.has("c"))}\n`);
          }
        } catch (e) {
          if (!(e instanceof DataError)) throw e;
          ctx.err(`jq: error (at ${input.name}:${lines}): ${e.message}\n`);
          status = 5;
        }
      }
    }
    return status;
  },
};

function sortKeys(v: J): J {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (isObj(v)) return { obj: new Map([...v.obj].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sortKeys(x)])) };
  return v;
}

export const JQ: Command[] = [jq];
