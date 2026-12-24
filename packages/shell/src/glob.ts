/**
 * Shell patterns, as bash and fnmatch read them: * and ? and [...] brackets, with a backslash making the next character
 * plain. Bash expands them against the folders on the way; find's -name matches them against one name.
 */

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
  word: "A-Za-z0-9_",
};
const escapeRe = (c: string) => c.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");

/** A bracket expression starting at `i` (the `[`) as a regex class, and where it ends; null when it never closes. */
function bracket(p: string, i: number): [string, number] | null {
  let j = i + 1;
  let out = "";
  if (p[j] === "!" || p[j] === "^") {
    out += "^";
    j++;
  }
  let first = true;
  while (j < p.length && (p[j] !== "]" || first)) {
    first = false;
    if (p.startsWith("[:", j)) {
      const close = p.indexOf(":]", j + 2);
      const cls = close < 0 ? undefined : CLASSES[p.slice(j + 2, close)];
      if (cls !== undefined) {
        out += cls;
        j = close + 2;
        continue;
      }
    }
    const c = p[j] === "\\" && j + 1 < p.length ? p[++j]! : p[j]!;
    if (p[j + 1] === "-" && p[j + 2] !== undefined && p[j + 2] !== "]") {
      out += `${escapeRe(c)}-${escapeRe(p[j + 2]!)}`;
      j += 3;
    } else {
      out += escapeRe(c);
      j++;
    }
  }
  return j < p.length ? [`[${out}]`, j + 1] : null;
}

/** A pattern as an anchored regular expression; `pathname` keeps * and ? from crossing a slash. */
export function patternRegex(p: string, opts: { pathname: boolean; fold?: boolean }): RegExp {
  let re = "";
  for (let i = 0; i < p.length; ) {
    const c = p[i]!;
    if (c === "*") {
      re += opts.pathname ? "[^/]*" : "[\\s\\S]*";
      i++;
    } else if (c === "?") {
      re += opts.pathname ? "[^/]" : "[\\s\\S]";
      i++;
    } else if (c === "[") {
      const b = bracket(p, i);
      if (b) {
        re += b[0];
        i = b[1];
      } else {
        re += "\\[";
        i++;
      }
    } else if (c === "\\" && i + 1 < p.length) {
      re += escapeRe(p[i + 1]!);
      i += 2;
    } else {
      re += escapeRe(c);
      i++;
    }
  }
  return new RegExp(`^${re}$`, opts.fold ? "i" : "");
}

/** Whether a name matches a pattern; with `period`, a leading dot must be matched by a dot in the pattern. */
export function fnmatch(pattern: string, name: string, opts: { period: boolean; pathname: boolean; fold?: boolean }): boolean {
  if (opts.period && name.startsWith(".") && !pattern.startsWith(".") && !pattern.startsWith("\\.")) return false;
  return patternRegex(pattern, opts).test(name);
}

/** Whether a pattern holds a * ? or [ that isn't escaped. */
export function hasGlob(p: string): boolean {
  for (let i = 0; i < p.length; i++) {
    if (p[i] === "\\") i++;
    else if (p[i] === "*" || p[i] === "?" || p[i] === "[") return true;
  }
  return false;
}

/** A pattern with its escapes taken out: what bash passes on when nothing matches. */
export const unescape = (p: string) => p.replace(/\\(.)/g, "$1");

/** Text made plain inside a pattern. */
export const escapeGlob = (s: string) => s.replace(/[\\*?[]/g, "\\$&");
