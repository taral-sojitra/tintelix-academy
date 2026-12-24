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
  /** Long option names and the letter each stands for. */
  long?: Record<string, string>;
  operand?: { label: string; note?: (word: string, ctx: NoteContext) => string };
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

type Read = { kind: "flags"; letters: string[]; unknown: string[] } | { kind: "long"; name: string; letter?: string } | { kind: "end" } | { kind: "operand" };

/** What one word is, given whether options have ended. */
function read(spec: OptionSpec, word: string, ended: boolean): Read {
  if (ended || word === "-" || !word.startsWith("-")) return { kind: "operand" };
  if (word === "--") return { kind: "end" };
  if (word.startsWith("--")) {
    const name = word.slice(2).split("=")[0]!;
    return { kind: "long", name, letter: spec.long?.[name] };
  }
  const letters = [...word.slice(1)];
  return { kind: "flags", letters, unknown: letters.filter((c) => !spec.flags?.[c]) };
}

/** The flags and operands a command runs with, or GNU's message for an option it doesn't have. */
export function parseArgs(name: string, spec: OptionSpec, words: string[]): { ok: true; flags: Set<string>; operands: string[] } | { ok: false; message: string } {
  const flags = new Set<string>();
  const operands: string[] = [];
  let ended = false;
  for (const word of words) {
    const r = read(spec, word, ended);
    if (r.kind === "end") ended = true;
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
      flags.add(r.letter);
    } else if (r.unknown.length) {
      if (spec.literalUnknown) {
        operands.push(word);
        if (spec.permute === false) ended = true;
        continue;
      }
      return { ok: false, message: `${name}: invalid option -- '${r.unknown[0]}'` };
    } else r.letters.forEach((c) => flags.add(c));
  }
  return { ok: true, flags, operands };
}

/** The command and each of its words, labelled with what they do here. */
export function labelArgs(name: string, summary: string, spec: OptionSpec, words: string[], ctx: NoteContext): Part[] {
  const parts: Part[] = [{ text: name, role: "command", label: "command", note: summary }];
  let ended = false;
  for (const word of words) {
    const r = read(spec, word, ended);
    if (r.kind === "end") {
      ended = true;
      parts.push({ text: word, role: "option", label: "option", note: "end of options: what follows is a name, even if it starts with -" });
    } else if (r.kind === "long" && (r.letter || !spec.literalUnknown)) {
      parts.push({ text: word, role: "option", label: "option", note: r.letter ? `--${r.name}: the same as -${r.letter}, ${spec.flags?.[r.letter]}` : `--${r.name} isn't an option of ${name}` });
    } else if (r.kind === "flags" && !(r.unknown.length && spec.literalUnknown)) {
      const note = r.letters.map((c) => (spec.flags?.[c] ? `-${c} ${spec.flags[c]}` : `-${c} not an option of ${name}`)).join("; ");
      parts.push({ text: word, role: "option", label: r.letters.length > 1 ? "options" : "option", note });
    } else {
      parts.push({ text: word, role: "operand", label: spec.operand?.label ?? "argument", note: spec.operand?.note?.(word, ctx) ?? "" });
      if (spec.permute === false) ended = true;
    }
  }
  return parts;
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
