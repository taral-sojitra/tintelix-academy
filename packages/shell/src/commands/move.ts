import { pathNote } from "../args";
import { quoteArg as q } from "../format";
import type { Node } from "../fs";
import { ERROR_TEXT, missing, sayError } from "./basic";
import type { Command, CommandContext } from "./types";

const baseName = (path: string) => path.replace(/\/+$/, "").slice(path.replace(/\/+$/, "").lastIndexOf("/") + 1);
const within = (folder: string, name: string) => (folder.endsWith("/") ? `${folder}${name}` : `${folder}/${name}`);

/**
 * cp's and mv's operands as [source, destination] pairs: the last operand is the target, and when it's a folder each
 * source goes inside it under its own name. Several sources need a folder. A number is the exit status of a refusal.
 */
function pairs(ctx: CommandContext, name: string, operands: string[]): [string, string][] | number {
  if (!operands.length) return missing(ctx, name, "missing file operand");
  if (operands.length === 1) return missing(ctx, name, `missing destination file operand after ${q(operands[0]!)}`);
  const sh = ctx.shell;
  const target = operands.at(-1)!;
  const sources = operands.slice(0, -1);
  const t = sh.fs.lookup(sh.resolve(target), sh.who());
  const intoFolder = t.ok && t.node.kind === "dir";
  if (sources.length > 1 && !intoFolder) {
    ctx.err(`${name}: target ${q(target)}: ${t.ok ? "Not a directory" : ERROR_TEXT[t.error.code]}\n`);
    return 1;
  }
  return sources.map((s) => [s, intoFolder ? within(target, baseName(s)) : target]);
}

/** Where a path would be with every link followed, even if its last name doesn't exist yet. */
function realPath(ctx: CommandContext, shown: string): string {
  const sh = ctx.shell;
  const found = sh.fs.lookup(sh.resolve(shown), sh.who());
  if (found.ok) return found.real;
  const trimmed = shown.replace(/\/+$/, "");
  const cut = trimmed.lastIndexOf("/");
  const folder = sh.fs.lookup(sh.resolve(cut < 0 ? "." : trimmed.slice(0, cut) || "/"), sh.who());
  return folder.ok ? within(folder.real, baseName(shown)) : sh.fs.normalize(sh.cwd, shown);
}

const cp: Command = {
  name: "cp",
  summary: "copies files and folders",
  spec: {
    flags: { r: "copy folders and everything in them", R: "copy folders and everything in them", v: "say each file copied" },
    long: { recursive: "r", verbose: "v" },
    operand: { label: "path", note: pathNote },
  },
  run(ctx, flags, operands) {
    const todo = pairs(ctx, "cp", operands);
    if (typeof todo === "number") return todo;
    const sh = ctx.shell;
    const who = sh.who();
    const recursive = flags.has("r") || flags.has("R");
    const said = (src: string, dst: string) => flags.has("v") && ctx.out(`${q(src)} -> ${q(dst)}\n`);

    const copy = (src: string, dst: string, node: Node): boolean => {
      if (node.kind !== "dir") {
        const r = sh.fs.copyFile(sh.resolve(src), sh.resolve(dst), who, sh.now, sh.umask());
        if (r.ok) said(src, dst);
        else if (r.side === "to") sayError(ctx, `cp: cannot create regular file ${q(dst)}: `, r.error);
        else sayError(ctx, r.error.code === "EACCES" ? `cp: cannot open ${q(src)} for reading: ` : `cp: cannot stat ${q(src)}: `, r.error);
        return r.ok;
      }
      const there = sh.fs.lookup(sh.resolve(dst), who);
      if (there.ok && there.node.kind !== "dir") {
        ctx.err(`cp: cannot overwrite non-directory ${q(dst)} with directory ${q(src)}\n`);
        return false;
      }
      if (!there.ok) {
        const made = sh.fs.mkdir(sh.resolve(dst), who, sh.now, sh.umask());
        if (!made.ok) {
          sayError(ctx, `cp: cannot create directory ${q(dst)}: `, made.error);
          return false;
        }
        const fresh = sh.fs.lookup(sh.resolve(dst), who);
        if (fresh.ok) fresh.node.mode = node.mode & 0o777 & ~sh.umask();
      }
      said(src, dst);
      const listed = sh.fs.list(sh.resolve(src), who);
      if (!listed.ok) {
        sayError(ctx, `cp: cannot access ${q(src)}: `, listed.error);
        return false;
      }
      let ok = true;
      for (const [name] of listed.entries) {
        const child = sh.fs.lookup(sh.resolve(within(src, name)), who);
        ok = (child.ok ? copy(within(src, name), within(dst, name), child.node) : (sayError(ctx, `cp: cannot stat ${q(within(src, name))}: `, child.error), false)) && ok;
      }
      return ok;
    };

    let status = 0;
    for (const [src, dst] of todo) {
      const s = sh.fs.lookup(sh.resolve(src), who);
      if (!s.ok) {
        sayError(ctx, `cp: cannot stat ${q(src)}: `, s.error);
        status = 1;
        continue;
      }
      if (s.node.kind === "dir" && !recursive) {
        ctx.err(`cp: -r not specified; omitting directory ${q(src)}\n`);
        status = 1;
        continue;
      }
      const d = sh.fs.lookup(sh.resolve(dst), who);
      if (d.ok && d.node === s.node) {
        ctx.err(`cp: ${q(src)} and ${q(dst)} are the same file\n`);
        status = 1;
        continue;
      }
      const real = realPath(ctx, dst);
      // Everything is inside /, so a copy of / can go nowhere.
      if (s.node.kind === "dir" && (s.real === "/" || real === s.real || real.startsWith(`${s.real}/`))) {
        ctx.err(`cp: cannot copy a directory, ${q(src)}, into itself, ${q(dst)}\n`);
        status = 1;
        continue;
      }
      if (!copy(src, dst, s.node)) status = 1;
    }
    return status;
  },
};

const mv: Command = {
  name: "mv",
  summary: "moves or renames files and folders",
  spec: { flags: { v: "say each move" }, long: { verbose: "v" }, operand: { label: "path", note: pathNote } },
  run(ctx, flags, operands) {
    const todo = pairs(ctx, "mv", operands);
    if (typeof todo === "number") return todo;
    const sh = ctx.shell;
    const who = sh.who();
    let status = 0;
    for (const [src, dst] of todo) {
      const s = sh.fs.lookup(sh.resolve(src), who, false);
      const d = sh.fs.lookup(sh.resolve(dst), who, false);
      let r;
      if (!s.ok) sayError(ctx, `mv: cannot stat ${q(src)}: `, s.error);
      else if (d.ok && d.node === s.node) ctx.err(`mv: ${q(src)} and ${q(dst)} are the same file\n`);
      else if ((r = sh.fs.rename(sh.resolve(src), sh.resolve(dst), who, sh.now)).ok) {
        if (flags.has("v")) ctx.out(`renamed ${q(src)} -> ${q(dst)}\n`);
        continue;
      } else if (r.error.code === "EINVAL") ctx.err(`mv: cannot move ${q(src)} to a subdirectory of itself, ${q(dst)}\n`);
      else if (r.error.code === "EISDIR") ctx.err(`mv: cannot overwrite directory ${q(dst)} with non-directory\n`);
      else if (r.error.code === "ENOTDIR" && d.ok && d.node.kind !== "dir") ctx.err(`mv: cannot overwrite non-directory ${q(dst)} with directory ${q(src)}\n`);
      else sayError(ctx, `mv: cannot move ${q(src)} to ${q(dst)}: `, r.error);
      status = 1;
    }
    return status;
  },
};

const rm: Command = {
  name: "rm",
  summary: "removes files, and folders with -r: there is no undo",
  spec: {
    flags: { r: "remove folders and everything in them", R: "remove folders and everything in them", f: "ignore missing files and never ask", v: "say each file removed", d: "remove empty folders" },
    long: { recursive: "r", force: "f", verbose: "v", dir: "d" },
    operand: { label: "path", note: pathNote },
  },
  run(ctx, flags, operands) {
    const force = flags.has("f");
    if (!operands.length) return force ? 0 : missing(ctx, "rm");
    const sh = ctx.shell;
    const who = sh.who();
    const recursive = flags.has("r") || flags.has("R");
    const asks = !force && ctx.stdin === null && who.uid !== 0;
    const said = new Set<string>();
    const noteOnce = (text: string) => {
      if (!said.has(text)) ctx.note(text);
      said.add(text);
    };

    /** Removes one entry (and with -r what's in it): "kept" when rm would have asked, "failed" after an error. */
    const remove = (shown: string, node: Node): "ok" | "kept" | "failed" => {
      // On a terminal, GNU asks before going into, or removing, a folder you can't write to: one question, not one per file.
      if (node.kind === "dir" && asks && !sh.fs.can(node, who, "write")) {
        ctx.err(`rm: ${recursive && node.children!.size ? "descend into" : "remove"} write-protected directory ${q(shown)}? \n`);
        noteOnce("rm asks before going into a folder you can't write to. This practice shell can't answer it, so the folder stays; rm -rf goes in without asking.");
        return "kept";
      }
      if (node.kind === "dir" && recursive) {
        const listed = sh.fs.list(sh.resolve(shown), who);
        if (!listed.ok) {
          sayError(ctx, `rm: cannot remove ${q(shown)}: `, listed.error);
          return "failed";
        }
        const results = listed.entries.map(([name, child]) => remove(within(shown, name), child));
        // After an error inside, GNU leaves the folders above it without a word; after a kept file, it tries them.
        if (results.includes("failed")) return "failed";
      }
      if (node.kind === "file" && asks && !sh.fs.can(node, who, "write")) {
        ctx.err(`rm: remove write-protected regular ${sh.fs.size(node) ? "" : "empty "}file ${q(shown)}? \n`);
        noteOnce("rm asks before removing a file you can't write to. This practice shell can't answer it, so the file stays; rm -f removes it without asking.");
        return "kept";
      }
      const r = sh.fs.remove(sh.resolve(shown), who, sh.now, { dir: node.kind === "dir" });
      if (!r.ok) {
        sayError(ctx, `rm: cannot remove ${q(shown)}: `, r.error);
        return "failed";
      }
      if (flags.has("v")) ctx.out(`removed ${node.kind === "dir" ? "directory " : ""}${q(shown)}\n`);
      return "ok";
    };

    let status = 0;
    for (const name of operands) {
      const last = baseName(name);
      if (recursive && (last === "." || last === "..")) {
        ctx.err(`rm: refusing to remove '.' or '..' directory: skipping ${q(name)}\n`);
        status = 1;
        continue;
      }
      const found = name ? sh.fs.lookup(sh.resolve(name), who, false) : ({ ok: false, error: { code: "ENOENT", path: "" } } as const);
      if (!found.ok) {
        if (force && found.error.code === "ENOENT") continue;
        sayError(ctx, `rm: cannot remove ${q(name)}: `, found.error);
        status = 1;
        continue;
      }
      if (recursive && found.real === "/") {
        ctx.err("rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe\n");
        status = 1;
        continue;
      }
      if (found.node.kind === "dir" && !recursive && !flags.has("d")) {
        ctx.err(`rm: cannot remove ${q(name)}: Is a directory\n`);
        status = 1;
        continue;
      }
      if (remove(name, found.node) === "failed") status = 1;
    }
    return status;
  },
};

export const MOVE: Command[] = [cp, mv, rm];
