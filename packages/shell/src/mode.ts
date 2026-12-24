/**
 * chmod's modes, as GNU compiles and applies them (gnulib's modechange.c): numbers set all twelve bits at once;
 * letters change the classes they name, and with no class named the umask holds some bits back.
 */
import type { Part } from "./args";

export interface ModeChange {
  op: "=" | "+" | "-";
  /** ordinary: the bits in value; copy: a class's current bits (g=u); x-if-any-x: X. */
  flag: "ordinary" | "copy" | "x-if-any-x";
  /** The bits the who letters cover; 0 when none were given. */
  affected: number;
  value: number;
  /** The bits the change names, so a folder keeps setuid and setgid that a short number doesn't mention. */
  mentioned: number;
}

const ALL = 0o7777;
const WHO: Record<string, number> = { u: 0o4700, g: 0o2070, o: 0o1007, a: ALL };
const COPY: Record<string, number> = { u: 0o700, g: 0o070, o: 0o007 };
const PERM: Record<string, number> = { r: 0o444, w: 0o222, x: 0o111, s: 0o6000, t: 0o1000 };
const isOp = (c: string | undefined): c is ModeChange["op"] => c === "=" || c === "+" || c === "-";

/** A mode word as a list of changes, or null when chmod would say invalid mode. */
export function compileMode(text: string): ModeChange[] | null {
  if (/^[0-7]/.test(text)) {
    if (!/^[0-7]+$/.test(text)) return null;
    let n = 0;
    for (const c of text) {
      n = n * 8 + Number(c);
      if (n > ALL) return null;
    }
    // Fewer than five digits leave a folder's setuid and setgid alone unless the number sets them.
    const mentioned = text.length < 5 ? (n & 0o6000) | 0o1777 : ALL;
    return [{ op: "=", flag: "ordinary", affected: ALL, value: n, mentioned }];
  }
  const out: ModeChange[] = [];
  let i = 0;
  for (;;) {
    let affected = 0;
    while (text[i] !== undefined && WHO[text[i]!] !== undefined) affected |= WHO[text[i++]!]!;
    if (!isOp(text[i])) return null;
    while (isOp(text[i])) {
      const op = text[i++] as ModeChange["op"];
      let value = 0;
      let flag: ModeChange["flag"] = "ordinary";
      const c = text[i];
      if (c !== undefined && COPY[c] !== undefined) {
        value = COPY[c]!;
        flag = "copy";
        i++;
      } else
        while (text[i] !== undefined && "rwxXst".includes(text[i]!)) {
          const p = text[i++]!;
          if (p === "X") flag = "x-if-any-x";
          else value |= PERM[p]!;
        }
      out.push({ op, flag, affected, value, mentioned: affected ? affected & value : value });
    }
    if (i === text.length) return out;
    if (text[i] !== "," || i + 1 === text.length) return null;
    i++;
  }
}

/** The mode after the changes, from `old`: gnulib's mode_adjust. */
export function adjustMode(old: number, dir: boolean, umask: number, changes: ModeChange[]): number {
  let mode = old & ALL;
  for (const ch of changes) {
    const omit = (dir ? 0o6000 : 0) & ~ch.mentioned;
    let value = ch.value;
    if (ch.flag === "copy") {
      value &= mode;
      value |= (value & 0o444 ? 0o444 : 0) | (value & 0o222 ? 0o222 : 0) | (value & 0o111 ? 0o111 : 0);
    } else if (ch.flag === "x-if-any-x" && (mode & 0o111 || dir)) value |= 0o111;
    value &= (ch.affected ? ch.affected : ~umask) & ~omit & ALL;
    if (ch.op === "=") {
      const preserved = (ch.affected ? ~ch.affected : 0) | omit;
      mode = (mode & preserved) | value;
    } else if (ch.op === "+") mode |= value;
    else mode &= ~value;
  }
  return mode & ALL;
}

const CLASS_NAMES: Record<string, string> = { u: "the owner", g: "the group", o: "others", a: "everyone" };
const PERM_NAMES: Record<string, string> = { r: "read", w: "write", x: "run", X: "run, for folders and files something may already run", s: "setuid or setgid", t: "sticky" };
const OP_NAMES = { "+": "add", "-": "take away", "=": "set exactly" } as const;
const join = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** One octal digit for a class: "read and run: 4+1". */
function digitNote(d: number): string {
  const bits = [
    [4, "read"],
    [2, "write"],
    [1, "run"],
  ].filter(([b]) => d & (b as number)) as [number, string][];
  return bits.length ? `${join(bits.map(([, n]) => n))}: ${bits.map(([b]) => b).join("+")}` : "nothing: 0";
}

function specialNote(d: number): string {
  const names = [
    [4, "setuid: it runs as its owner"],
    [2, "setgid: it runs as its group, and a folder's new files take its group"],
    [1, "sticky: in a folder, only owners may remove their files"],
  ].filter(([b]) => d & (b as number));
  return names.length ? names.map(([, n]) => n).join("; ") : "no special bits: 0";
}

/** A mode word in its labelled parts for the breakdown card: who, operation and permissions, or digit by digit. */
export function modeParts(word: string): Part[] {
  const part = (text: string, label: string, note: string): Part => ({ text, role: "operand", label, note });
  if (!compileMode(word)) return [part(word, "mode", "not a mode chmod understands")];
  if (/^[0-7]+$/.test(word)) {
    const classes = word.slice(-3).padStart(3, "0");
    const head = word.length > 3 ? [part(word.slice(0, -3), "special", specialNote(Number.parseInt(word.slice(0, -3), 8) & 7))] : [];
    const tail = word.length >= 3 ? [...classes] : [...word];
    const who = ["owner", "group", "others"].slice(3 - tail.length);
    return [...head, ...tail.map((d, i) => part(d, who[i]!, digitNote(Number(d))))];
  }
  const out: Part[] = [];
  for (const [n, clause] of word.split(",").entries()) {
    if (n) out.push(part(",", "and", "then the next change"));
    const who = /^[ugoa]*/.exec(clause)![0];
    if (who) out.push(part(who, "who", join([...new Set(who)].map((c) => CLASS_NAMES[c]!))));
    for (const m of clause.slice(who.length).matchAll(/([=+-])([ugo]|[rwxXst]*)/g)) {
      const [, op, perms] = m as unknown as [string, keyof typeof OP_NAMES, string];
      out.push(part(op, "operation", who ? OP_NAMES[op] : `${OP_NAMES[op]}, for everyone the umask allows`));
      if (perms && COPY[perms] !== undefined) out.push(part(perms, "permissions", `what ${CLASS_NAMES[perms]} has now`));
      else if (perms) out.push(part(perms, "permissions", [...perms].map((c) => PERM_NAMES[c]!).join(", ")));
    }
  }
  return out;
}
