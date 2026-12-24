import { pathNote } from "../args";
import { quoteArg as q, quoteName } from "../format";
import { modeString, type Node } from "../fs";
import { adjustMode, compileMode, modeParts } from "../mode";
import { accounts } from "../users";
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

/** What chown or chgrp was asked for: ids to set (null: leave), and the names -v says, as GNU shows them. */
type Owner = { uid: number | null; gid: number | null; user: string | null; group: string | null };

/** OWNER[:[GROUP]] or :GROUP, by name or number; user: means the user's login group. A string is the error to print. */
function parseOwner(ctx: CommandContext, spec: string): Owner | string {
  const acc = accounts(ctx.shell.fs);
  const colon = spec.indexOf(":");
  const u = colon < 0 ? spec : spec.slice(0, colon);
  const g = colon < 0 ? null : spec.slice(colon + 1);
  if (!u && !g) return { uid: null, gid: null, user: null, group: null };
  const user = u ? acc.user(u) : undefined;
  if (u && !user) return `chown: invalid user: ‘${spec}’`;
  if (g === "") return { uid: user!.uid, gid: user!.gid, user: u, group: acc.group(user!.gid) };
  const group = g ? acc.groupEntry(g) : undefined;
  if (g && !group) return `chown: invalid group: ‘${spec}’`;
  return { uid: user?.uid ?? null, gid: group?.gid ?? null, user: u, group: g };
}

/** GNU's user_group_str: "user:group", "user" or "group", whichever were asked for. */
const spec = (user: string | null, group: string | null) => (user !== null && group !== null ? `${user}:${group}` : (user ?? group ?? ""));

/** chown and chgrp's shared work: each file, its contents first with -R, and -v's lines in GNU's shapes. */
function changeOwners(ctx: CommandContext, cmd: "chown" | "chgrp", flags: Set<string>, owner: Owner, files: string[]): number {
  const sh = ctx.shell;
  const who = sh.who();
  const acc = accounts(sh.fs);
  const what = owner.user !== null ? "ownership" : "group";
  return walk(ctx, cmd, files, flags.has("R"), "post", (shown) => {
    const found = sh.fs.lookup(sh.resolve(shown), who);
    if (!found.ok) return false;
    const { uid, gid } = found.node;
    const old = spec(owner.user !== null ? acc.name(uid) : null, owner.group !== null ? acc.group(gid) : null);
    const want = spec(owner.user, owner.group);
    const r = sh.fs.chown(sh.resolve(shown), who, owner.uid, owner.gid);
    if (!r.ok) {
      if (!flags.has("f")) sayError(ctx, `${cmd}: changing ${what === "ownership" ? "ownership" : "group"} of ${q(shown)}: `, r.error);
      if (flags.has("v")) ctx.out(`failed to change ${what} of ${q(shown)} from ${old} to ${want}\n`);
      return false;
    }
    const changed = (owner.uid !== null && owner.uid !== uid) || (owner.gid !== null && owner.gid !== gid);
    if (flags.has("v") || (flags.has("c") && changed)) {
      if (!want) ctx.out(`ownership of ${q(shown)} retained\n`);
      else ctx.out(changed ? `changed ${what} of ${q(shown)} from ${old} to ${want}\n` : `${what} of ${q(shown)} retained as ${want}\n`);
    }
    return true;
  });
}

const OWNER_FLAGS = {
  flags: { R: "every file and folder inside too", v: "say what happened to each file", c: "say only what changed", f: "don't say why a change failed" },
  long: { recursive: "R", verbose: "v", changes: "c", silent: "f", quiet: "f" },
};

/** chown's first operand in its parts: the owner, the colon, the group. */
function ownerParts(word: string) {
  const part = (text: string, label: string, note: string) => ({ text, role: "operand" as const, label, note });
  const colon = word.indexOf(":");
  if (colon < 0) return [part(word, "owner", `the user ${word} becomes the owner`)];
  const u = word.slice(0, colon);
  const g = word.slice(colon + 1);
  return [
    ...(u ? [part(u, "owner", `the user ${u} becomes the owner`)] : []),
    part(":", "then", g ? "and the group" : "and the owner's own group becomes the group"),
    ...(g ? [part(g, "group", `the group ${g}`)] : []),
  ];
}

const chown: Command = {
  name: "chown",
  summary: "hands a file to another owner and group",
  spec: { ...OWNER_FLAGS, operand: { label: "file", note: pathNote, split: (w, i) => (i === 0 ? ownerParts(w) : null) } },
  run(ctx, flags, operands) {
    if (!operands.length) return missing(ctx, "chown");
    const [text, ...files] = operands as [string, ...string[]];
    if (!files.length) return missing(ctx, "chown", `missing operand after ‘${text}’`);
    const owner = parseOwner(ctx, text);
    if (typeof owner === "string") {
      ctx.err(`${owner}\n`);
      return 1;
    }
    return changeOwners(ctx, "chown", flags, owner, files);
  },
};

const chgrp: Command = {
  name: "chgrp",
  summary: "moves a file into another group",
  spec: { ...OWNER_FLAGS, operand: { label: "file", note: pathNote, split: (w, i) => (i === 0 ? [{ text: w, role: "operand", label: "group", note: `the group ${w}` }] : null) } },
  run(ctx, flags, operands) {
    if (!operands.length) return missing(ctx, "chgrp");
    const [name, ...files] = operands as [string, ...string[]];
    if (!files.length) return missing(ctx, "chgrp", `missing operand after ‘${name}’`);
    const group = accounts(ctx.shell.fs).groupEntry(name);
    if (!group) {
      ctx.err(`chgrp: invalid group: ‘${name}’\n`);
      return 1;
    }
    return changeOwners(ctx, "chgrp", flags, { uid: null, gid: group.gid, user: null, group: name }, files);
  },
};

export const PERMS: Command[] = [chmod, chown, chgrp];
