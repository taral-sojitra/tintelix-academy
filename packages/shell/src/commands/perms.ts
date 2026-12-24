import { pathNote } from "../args";
import { quoteArg as q, quoteName } from "../format";
import { modeString, type Node } from "../fs";
import { adjustMode, compileMode, modeParts } from "../mode";
import { missing, sayError } from "./basic";
import type { Command, CommandContext } from "./types";

const within = (folder: string, name: string) => (folder.endsWith("/") ? `${folder}${name}` : `${folder}/${name}`);
const octal = (mode: number) => mode.toString(8).padStart(4, "0");
const perms = (mode: number, kind: Node["kind"]) => modeString({ kind, mode, uid: 0, gid: 0, mtime: 0 }).slice(1);
const described = (mode: number, kind: Node["kind"]) => `${octal(mode)} (${perms(mode, kind)})`;

/** Each path, then with -R everything under each folder: in order (preorder) or children first (postorder, as chown). */
function walk(ctx: CommandContext, cmd: string, operands: string[], recursive: boolean, order: "pre" | "post", visit: (shown: string) => boolean): number {
  const sh = ctx.shell;
  const who = sh.who();
  let status = 0;
  const go = (shown: string, top: boolean) => {
    // Links named on the command line are followed; links met inside a folder are left alone.
    const self = sh.fs.lookup(sh.resolve(shown), who, top);
    if (!self.ok) {
      sayError(ctx, `${cmd}: cannot access ${q(shown)}: `, self.error);
      status = 1;
      return;
    }
    if (!top && self.node.kind === "link") return;
    if (order === "pre" && !visit(shown)) status = 1;
    // Looked up again after the visit: a chmod may have changed what dev may do with the folder.
    const now = recursive ? sh.fs.lookup(sh.resolve(shown), who) : null;
    if (now?.ok && now.node.kind === "dir") {
      const listed = sh.fs.list(sh.resolve(shown), who);
      if (!listed.ok) {
        sayError(ctx, `${cmd}: cannot read directory ${q(shown)}: `, listed.error);
        status = 1;
      } else for (const [name] of listed.entries) go(within(shown, name), false);
    }
    if (order === "post" && !visit(shown)) status = 1;
  };
  for (const name of operands) go(name, true);
  return status;
}

const chmod: Command = {
  name: "chmod",
  summary: "changes who may read, write and run a file",
  spec: {
    flags: { R: "every file and folder inside too", v: "say what happened to each file", c: "say only what changed", f: "don't say why a change failed" },
    long: { recursive: "R", verbose: "v", changes: "c", silent: "f", quiet: "f" },
    dashOperand: /^-[rwxXst]+$/,
    operand: { label: "file", note: pathNote, split: (w, i) => (i === 0 ? modeParts(w) : null) },
  },
  run(ctx, flags, operands) {
    if (!operands.length) return missing(ctx, "chmod");
    const [text, ...files] = operands as [string, ...string[]];
    if (!files.length) return missing(ctx, "chmod", `missing operand after ‘${text}’`);
    const changes = compileMode(text);
    if (!changes) {
      ctx.err(`chmod: invalid mode: ‘${text}’\nTry 'chmod --help' for more information.\n`);
      return 1;
    }
    const sh = ctx.shell;
    const who = sh.who();
    const umask = sh.umask();
    return walk(ctx, "chmod", files, flags.has("R"), "pre", (shown) => {
      const found = sh.fs.lookup(sh.resolve(shown), who);
      if (!found.ok) return false;
      const { mode: old, kind } = found.node;
      const dir = kind === "dir";
      const mode = adjustMode(old, dir, umask, changes);
      const r = sh.fs.chmod(sh.resolve(shown), who, mode);
      if (!r.ok) {
        if (!flags.has("f")) sayError(ctx, `chmod: changing permissions of ${q(shown)}: `, r.error);
        if (flags.has("v")) ctx.out(`failed to change mode of ${q(shown)} from ${described(old, kind)} to ${described(mode, kind)}\n`);
        return false;
      }
      if (flags.has("v") || (flags.has("c") && mode !== (old & 0o7777))) ctx.out(mode !== (old & 0o7777) ? `mode of ${q(shown)} changed from ${described(old, kind)} to ${described(mode, kind)}\n` : `mode of ${q(shown)} retained as ${described(mode, kind)}\n`);
      // Without a who, the umask may have kept a bit the mode meant to change: GNU says so.
      const naive = adjustMode(old, dir, 0, changes);
      if (mode & ~naive & 0o7777) {
        ctx.err(`chmod: ${quoteName(shown)}: new permissions are ${perms(mode, kind)}, not ${perms(naive, kind)}\n`);
        return false;
      }
      return true;
    });
  },
};

export const PERMS: Command[] = [chmod];
