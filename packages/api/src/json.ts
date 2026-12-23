/**
 * A strict JSON reader (RFC 8259) that says where a body goes wrong and why, in plain words. The JS engine's own
 * JSON.parse errors differ between browsers, so the shop uses this one: Chrome, Firefox and Node all say the same.
 */
export type JsonRead = { ok: true; value: unknown } | { ok: false; line: number; column: number; message: string };

class Stop extends Error {
  constructor(
    public at: number,
    public reason: string,
  ) {
    super(reason);
  }
}

const WS = new Set([" ", "\t", "\n", "\r"]);
const LITERALS: Record<string, unknown> = { true: true, false: false, null: null };

export function readJson(text: string): JsonRead {
  let i = 0;
  const stop = (reason: string, at = i): never => {
    throw new Stop(at, reason);
  };
  const space = () => {
    while (i < text.length && WS.has(text[i]!)) i++;
  };
  const ends = (what: string) => stop(`the body ends too soon: ${what} is missing`);

  function string(): string {
    const start = i;
    i++;
    while (i < text.length) {
      const c = text[i]!;
      if (c === '"') {
        i++;
        return JSON.parse(text.slice(start, i)) as string;
      }
      if (c === "\n" || c === "\r") stop("a string can't run onto the next line: write \\n for a line break");
      if (c.charCodeAt(0) < 0x20) stop("a string can't hold a control character: write it as an escape, like \\t");
      if (c === "\\") {
        const e = text[i + 1];
        if (e === undefined) ends('a closing "');
        if (e === "u") {
          if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) stop("\\u needs four hex digits, like \\u00e9");
          i += 6;
          continue;
        }
        if (!'"\\/bfnrt'.includes(e!)) stop(`\\${e} isn't an escape JSON knows: use \\", \\\\, \\n, \\t or \\u and four hex digits`);
        i += 2;
        continue;
      }
      i++;
    }
    return ends('a closing "');
  }

  function number(): number {
    const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i));
    const after = m ? text[i + m[0].length] : undefined;
    if (!m || (after !== undefined && /[0-9.eE+\-]/.test(after))) stop("this isn't a JSON number");
    i += m![0].length;
    return Number(m![0]);
  }

  function value(): unknown {
    space();
    if (i >= text.length) return ends("a value");
    const c = text[i]!;
    if (c === "{") return object();
    if (c === "[") return array();
    if (c === '"') return string();
    if (c === "'") return stop("single quotes aren't JSON: use double quotes");
    if (c === "-" || c === "+" || c === "." || (c >= "0" && c <= "9")) return number();
    const word = /^[A-Za-z_$][\w$]*/.exec(text.slice(i))?.[0];
    if (word !== undefined && Object.hasOwn(LITERALS, word)) {
      i += word.length;
      return LITERALS[word];
    }
    if (word !== undefined && Object.hasOwn(LITERALS, word.toLowerCase())) return stop("expected a value: true, false and null are written in lowercase");
    return stop("expected a value");
  }

  function object(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    i++;
    space();
    if (text[i] === "}") {
      i++;
      return out;
    }
    for (;;) {
      space();
      if (i >= text.length) return ends("a }");
      const c = text[i]!;
      if (c === "}") return stop("a trailing comma isn't allowed in JSON");
      if (c === "'") return stop("single quotes aren't JSON: use double quotes");
      if (c !== '"') return stop('property names need double quotes, like "name"');
      const key = string();
      space();
      if (i >= text.length) return ends("a }");
      if (text[i] !== ":") return stop("expected a colon after the property name");
      i++;
      out[key] = value();
      space();
      if (i >= text.length) return ends("a }");
      if (text[i] === ",") {
        i++;
        continue;
      }
      if (text[i] === "}") {
        i++;
        return out;
      }
      return stop(`expected a comma or } but found ${text[i]}`);
    }
  }

  function array(): unknown[] {
    const out: unknown[] = [];
    i++;
    space();
    if (text[i] === "]") {
      i++;
      return out;
    }
    for (;;) {
      space();
      if (i >= text.length) return ends("a ]");
      if (text[i] === "]") return stop("a trailing comma isn't allowed in JSON");
      out.push(value());
      space();
      if (i >= text.length) return ends("a ]");
      if (text[i] === ",") {
        i++;
        continue;
      }
      if (text[i] === "]") {
        i++;
        return out;
      }
      return stop(`expected a comma or ] but found ${text[i]}`);
    }
  }

  try {
    const v = value();
    space();
    if (i < text.length) stop("unexpected text after the JSON value");
    return { ok: true, value: v };
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
    const before = text.slice(0, e.at);
    const line = before.split("\n").length;
    const column = e.at - (before.lastIndexOf("\n") + 1) + 1;
    return { ok: false, line, column, message: e.reason };
  }
}
