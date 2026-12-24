import { pathNote } from "../args";
import { quoteArg } from "../format";
import type { FsError } from "../fs";
import { missing, sayError } from "./basic";
import type { Command } from "./types";

const ENOENT = (path: string): FsError => ({ code: "ENOENT", path });

/** Each folder on the way to a path, as typed: "a/../b" gives "a", "a/..", "a/../b". */
const prefixes = (path: string) => [...path.matchAll(/[^/]+/g)].map((m) => path.slice(0, m.index + m[0].length));

const mkdir: Command = {
  name: "mkdir",
  summary: "makes folders",
  spec: {
    flags: { p: "make the folders above too, and don't mind if it exists", v: "say each folder made" },
    long: { parents: "p", verbose: "v" },
    operand: { label: "folder", note: pathNote },
  },
  run(ctx, flags, operands) {
    if (!operands.length) return missing(ctx, "mkdir");
    const sh = ctx.shell;
    const who = sh.who();
    let status = 0;
    const make = (shown: string): FsError | null => {
      const r = sh.fs.mkdir(sh.resolve(shown), who, sh.now, sh.umask());
      if (!r.ok) return r.error;
      if (flags.has("v")) ctx.out(`mkdir: created directory ${quoteArg(shown)}\n`);
      return null;
    };
    const failed = (shown: string, error: FsError) => {
      sayError(ctx, `mkdir: cannot create directory ‘${shown}’: `, error);
      status = 1;
    };
    for (const name of operands) {
      if (!name) {
        failed(name, ENOENT(name));
        continue;
      }
      if (!flags.has("p")) {
        const error = make(name);
        if (error) failed(name, error);
        continue;
      }
      const steps = prefixes(name);
      for (const [i, step] of steps.entries()) {
        const found = sh.fs.lookup(sh.resolve(step), who);
        if (found.ok) {
          if (found.node.kind === "dir") continue;
          failed(step, { code: i === steps.length - 1 ? "EEXIST" : "ENOTDIR", path: step });
          break;
        }
        const error = make(step);
        if (error) {
          failed(step, error);
          break;
        }
      }
    }
    return status;
  },
};

const rmdir: Command = {
  name: "rmdir",
  summary: "removes empty folders",
  spec: { flags: { p: "remove the empty folders above too" }, long: { parents: "p" }, operand: { label: "folder", note: pathNote } },
  run(ctx, flags, operands) {
    if (!operands.length) return missing(ctx, "rmdir");
    const sh = ctx.shell;
    const who = sh.who();
    let status = 0;
    const remove = (shown: string, what: string) => {
      const r = shown ? sh.fs.remove(sh.resolve(shown), who, sh.now, { dir: true }) : { ok: false as const, error: ENOENT(shown) };
      if (r.ok) return true;
      sayError(ctx, `rmdir: failed to remove ${what}${quoteArg(shown)}: `, r.error);
      status = 1;
      return false;
    };
    for (const name of operands) {
      if (!remove(name, "") || !flags.has("p")) continue;
      // -p: then the folder above, as typed, until one fails or the path runs out.
      let path = name;
      for (;;) {
        path = path.replace(/\/+$/, "");
        const cut = path.lastIndexOf("/");
        if (cut < 0) break;
        path = path.slice(0, cut);
        if (!path || !remove(path, "directory ")) break;
      }
    }
    return status;
  },
};

const touch: Command = {
  name: "touch",
  summary: "makes an empty file, or sets a file's time to now",
  spec: { flags: { c: "don't create the file if it isn't there" }, long: { "no-create": "c" }, operand: { label: "file", note: pathNote } },
  run(ctx, flags, operands) {
    if (!operands.length) return missing(ctx, "touch", "missing file operand");
    const sh = ctx.shell;
    let status = 0;
    for (const name of operands) {
      const r = name ? sh.fs.touch(sh.resolve(name), sh.who(), sh.now, { umask: sh.umask(), create: !flags.has("c") }) : { ok: false as const, error: ENOENT(name) };
      if (r.ok || (flags.has("c") && r.error.code === "ENOENT")) continue;
      sayError(ctx, `touch: cannot touch ${quoteArg(name)}: `, r.error);
      status = 1;
    }
    return status;
  },
};

export const MAKE: Command[] = [mkdir, rmdir, touch];
