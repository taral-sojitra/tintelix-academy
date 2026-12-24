/**
 * Each command's options, written once: the same spec parses the words a command runs with and labels them for the
 * breakdown card, so the card can't disagree with what runs (the LLD's "each command's parser also labels its own
 * arguments").
 */

export interface NoteContext {
  cwd: string;
  home: string;
}

export interface OptionSpec {
  /** Option letters and what each does. */
  flags?: Record<string, string>;
  /** Option letters that take a value (head's -n 5), and what the value is. */
  values?: Record<string, string>;
  /** Value letters that may repeat, their values joined by newlines (grep -e a -e b is the patterns a and b). */
  repeat?: string[];
  /** The value letter that -NUM stands for: head -5 is head -n 5. */
  number?: string;
  /** Long option names and the letter each stands for. */
  long?: Record<string, string>;
  /** Letters that stand only for a long option (curl's --json): the breakdown names the long form alone. */
  longOnly?: string[];
  /** split: an operand shown as several labelled parts (chmod's mode as who, operation, permissions); index counts operands from 0. */
  operand?: { label: string; note?: (word: string, ctx: NoteContext, index: number) => string; split?: (word: string, index: number) => Part[] | null };
  /** Every word is an operand, read by the command itself (find's expression). */
  raw?: boolean;
  /** Labels for every word, when the command reads them itself (find). */
  labels?: (words: string[], ctx: NoteContext) => Part[];
  /** Words that start with a dash but are operands: chmod -w file. */
  dashOperand?: RegExp;
  /** GNU tools take options after operands too; bash builtins stop at the first operand. Default true. */
  permute?: boolean;
  /** echo's way: a word with an unknown letter is text, not an error. */
  literalUnknown?: boolean;
}

export interface Part {
  text: string;
  role: "command" | "option" | "operand" | "operator" | "redirect" | "unknown";
  label: string;
  note: string;
}

type Read =
  /** Letters, the last of them perhaps taking a value: joined to it (-n5) or in the next word (-n 5). */
  | { kind: "flags"; letters: string[]; unknown: string[]; valued?: string; joined?: string }
  | { kind: "long"; name: string; letter?: string; value?: string }
  | { kind: "number"; text: string }
  | { kind: "end" }
  | { kind: "operand" };

const describe = (spec: OptionSpec, c: string) => spec.flags?.[c] ?? spec.values?.[c];

/** What one word is, given whether options have ended. */
function read(spec: OptionSpec, word: string, ended: boolean): Read {
  if (ended || word === "-" || !word.startsWith("-") || spec.dashOperand?.test(word)) return { kind: "operand" };
  if (word === "--") return { kind: "end" };
  if (word.startsWith("--")) {
    const [name, ...rest] = word.slice(2).split("=");
    return { kind: "long", name: name!, letter: spec.long?.[name!], ...(rest.length ? { value: rest.join("=") } : {}) };
  }
  if (spec.number && /^-\d+$/.test(word)) return { kind: "number", text: word.slice(1) };
  const chars = [...word.slice(1)];
  const letters: string[] = [];
  for (const [i, c] of chars.entries()) {
    letters.push(c);
    if (spec.values?.[c]) {
      const rest = chars.slice(i + 1).join("");
      return { kind: "flags", letters, unknown: letters.filter((l) => !describe(spec, l)), valued: c, ...(rest ? { joined: rest } : {}) };
    }
  }
  return { kind: "flags", letters, unknown: letters.filter((l) => !describe(spec, l)) };
}

export type Parsed = { ok: true; flags: Set<string>; operands: string[]; values: Map<string, string> } | { ok: false; message: string };

/** The flags, values and operands a command runs with, or GNU's message for an option it doesn't have. */
export function parseArgs(name: string, spec: OptionSpec, words: string[]): Parsed {
  if (spec.raw) return { ok: true, flags: new Set(), operands: words, values: new Map() };
  const flags = new Set<string>();
  const values = new Map<string, string>();
  const set = (letter: string, value: string) => values.set(letter, spec.repeat?.includes(letter) && values.has(letter) ? `${values.get(letter)}\n${value}` : value);
  const operands: string[] = [];
  let ended = false;
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    const r = read(spec, word, ended);
    if (r.kind === "end") ended = true;
    else if (r.kind === "number") values.set(spec.number!, r.text);
    else if (r.kind === "operand") {
      operands.push(word);
      if (spec.permute === false) ended = true;
    } else if (r.kind === "long") {
      if (!r.letter) {
        if (spec.literalUnknown) {
          operands.push(word);
          if (spec.permute === false) ended = true;
          continue;
        }
        return { ok: false, message: `${name}: unrecognized option '--${r.name}'` };
      }
      if (!spec.values?.[r.letter]) {
        flags.add(r.letter);
        // --preserve-env=SHOP_ENV: a flag's long form can carry a list; the command reads it as the flag's value.
        if (r.value !== undefined) set(r.letter, r.value);
      } else if (r.value !== undefined) set(r.letter, r.value);
      else if (i + 1 < words.length) set(r.letter, words[++i]!);
      else return { ok: false, message: `${name}: option '--${r.name}' requires an argument` };
    } else if (r.unknown.length) {
      if (spec.literalUnknown) {
        operands.push(word);
        if (spec.permute === false) ended = true;
        continue;
      }
      return { ok: false, message: `${name}: invalid option -- '${r.unknown[0]}'` };
    } else {
      r.letters.filter((c) => c !== r.valued).forEach((c) => flags.add(c));
      if (r.valued) {
        if (r.joined !== undefined) set(r.valued, r.joined);
        else if (i + 1 < words.length) set(r.valued, words[++i]!);
        else return { ok: false, message: `${name}: option requires an argument -- '${r.valued}'` };
      }
    }
  }
  return { ok: true, flags, operands, values };
}

/** The command and each of its words, labelled with what they do here. */
export function labelArgs(name: string, summary: string, spec: OptionSpec, words: string[], ctx: NoteContext): Part[] {
  const parts: Part[] = [{ text: name, role: "command", label: "command", note: summary }];
  if (spec.labels) return [...parts, ...spec.labels(words, ctx)];
  let ended = false;
  let operandIndex = 0;
  // The next word is an option's value: label it as one.
  const valueNext = (i: number, letter: string, option: string) => {
    const next = words[i + 1];
    if (next === undefined) return i;
    parts.push({ text: next, role: "option", label: "value", note: `${spec.values![letter]}, for ${option}` });
    return i + 1;
  };
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    const r = read(spec, word, ended);
    if (r.kind === "end") {
      ended = true;
      parts.push({ text: word, role: "option", label: "option", note: "end of options: what follows is a name, even if it starts with -" });
    } else if (r.kind === "number") {
      parts.push({ text: word, role: "option", label: "option", note: `${word}: the same as -${spec.number} ${r.text}, ${spec.values![spec.number!]}` });
    } else if (r.kind === "long" && r.letter && spec.values?.[r.letter]) {
      const valued = r.value !== undefined;
      const only = spec.longOnly?.includes(r.letter);
      parts.push({ text: word, role: "option", label: "option", note: only ? `${spec.values[r.letter]}${valued ? `: ${r.value}` : ""}` : valued ? `${word}: the same as -${r.letter} ${r.value}, ${spec.values[r.letter]}` : `--${r.name}: the same as -${r.letter}, ${spec.values[r.letter]}` });
      if (!valued) i = valueNext(i, r.letter, `--${r.name}`);
    } else if (r.kind === "long" && (r.letter || !spec.literalUnknown)) {
      parts.push({ text: word, role: "option", label: "option", note: r.letter ? `--${r.name}: the same as -${r.letter}, ${spec.flags?.[r.letter]}` : `--${r.name} isn't an option of ${name}` });
    } else if (r.kind === "flags" && !(r.unknown.length && spec.literalUnknown)) {
      const note = r.letters.map((c) => (describe(spec, c) ? `-${c} ${describe(spec, c)}${c === r.valued && r.joined !== undefined ? `: ${r.joined}` : ""}` : `-${c} not an option of ${name}`)).join("; ");
      parts.push({ text: word, role: "option", label: r.letters.length > 1 ? "options" : "option", note });
      if (r.valued && r.joined === undefined) i = valueNext(i, r.valued, `-${r.valued}`);
    } else {
      const index = operandIndex++;
      const split = spec.operand?.split?.(word, index);
      if (split) parts.push(...split);
      else parts.push({ text: word, role: "operand", label: spec.operand?.label ?? "argument", note: spec.operand?.note?.(word, ctx, index) ?? "" });
      if (spec.permute === false) ended = true;
    }
  }
  return parts;
}

/** Where the first operand is among a command's words: after its options and their values (sudo -u www-data cat f → 2). */
export function firstOperand(spec: OptionSpec, words: string[]): number {
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (w === "--") return i + 1;
    if (w === "-" || !w.startsWith("-")) return i;
    if (w.startsWith("--")) {
      const letter = spec.long?.[w.slice(2)];
      if (letter && spec.values?.[letter] && !w.includes("=")) i++;
      continue;
    }
    const r = read(spec, w, false);
    if (r.kind === "flags" && r.valued && r.joined === undefined) i++;
  }
  return words.length;
}

/** What a path word means, said plainly. */
export function pathNote(word: string, ctx: NoteContext): string {
  if (word === "/") return "the root: the top of the tree";
  if (word === "~") return `your home folder, ${ctx.home}`;
  if (word.startsWith("~/")) return `a path from your home folder: ${ctx.home}${word.slice(1)}`;
  if (word === "..") return "the folder above this one";
  if (word === ".") return "this folder";
  if (word.startsWith("/")) return "an absolute path: it starts at /";
  return `a relative path: it starts in ${ctx.cwd}`;
}
