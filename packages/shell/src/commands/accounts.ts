import type { Who } from "../fs";
import { accounts, type Accounts } from "../users";
import type { Command, CommandContext } from "./types";

/** A named user's ids, as id and groups look them up: uid, primary group, then every group that lists them. */
function lookup(acc: Accounts, key: string): { name: string; who: Who } | undefined {
  const u = acc.user(key);
  const who = u && acc.who(u.name);
  return u && who ? { name: u.name, who } : undefined;
}

const id: Command = {
  name: "id",
  summary: "prints a user's id, group id and groups",
  spec: {
    flags: { u: "only the user id", g: "only the primary group id", G: "only the group ids", n: "names instead of numbers, with -u, -g or -G" },
    long: { user: "u", group: "g", groups: "G", name: "n" },
    operand: { label: "user", note: (w) => `the user ${w}` },
  },
  run(ctx, flags, operands) {
    const sh = ctx.shell;
    const acc = accounts(sh.fs);
    const only = ["u", "g", "G"].filter((f) => flags.has(f));
    if (only.length > 1) {
      ctx.err('id: cannot print "only" of more than one choice\n');
      return 1;
    }
    if (flags.has("n") && !only.length) {
      ctx.err("id: cannot print only names or real IDs in default format\n");
      return 1;
    }
    let target: Who = sh.who();
    if (operands[0] !== undefined) {
      const found = lookup(acc, operands[0]);
      if (!found) {
        ctx.err(`id: '${operands[0]}': no such user\n`);
        return 1;
      }
      target = found.who;
    }
    const n = flags.has("n");
    if (only[0] === "u") ctx.out(`${n ? acc.name(target.uid) : target.uid}\n`);
    else if (only[0] === "g") ctx.out(`${n ? acc.group(target.gids[0]!) : target.gids[0]}\n`);
    else if (only[0] === "G") ctx.out(`${target.gids.map((g) => (n ? acc.group(g) : g)).join(" ")}\n`);
    else ctx.out(`uid=${target.uid}(${acc.name(target.uid)}) gid=${target.gids[0]}(${acc.group(target.gids[0]!)}) groups=${target.gids.map((g) => `${g}(${acc.group(g)})`).join(",")}\n`);
    return 0;
  },
};

const groups: Command = {
  name: "groups",
  summary: "names the groups a user is in",
  spec: { operand: { label: "user", note: (w) => `the user ${w}` } },
  run(ctx, _flags, operands) {
    const sh = ctx.shell;
    const acc = accounts(sh.fs);
    const names = (who: Who) => who.gids.map((g) => acc.group(g)).join(" ");
    if (!operands.length) {
      ctx.out(`${names(sh.who())}\n`);
      return 0;
    }
    let status = 0;
    for (const key of operands) {
      const found = lookup(acc, key);
      if (found) ctx.out(`${key} : ${names(found.who)}\n`);
      else {
        ctx.err(`groups: '${key}': no such user\n`);
        status = 1;
      }
    }
    return status;
  },
};

const getentUsage = (ctx: CommandContext, message: string) => {
  ctx.err(`${message}\nTry \`getent --help' or \`getent --usage' for more information.\n`);
  return 1;
};

const getent: Command = {
  name: "getent",
  summary: "prints entries from the user and group lists: getent passwd dev",
  spec: { operand: { label: "database or key", note: (w) => (w === "passwd" ? "the user list, /etc/passwd" : w === "group" ? "the group list, /etc/group" : `the entry for ${w}`) } },
  run(ctx, _flags, operands) {
    const [db, ...keys] = operands;
    if (!db) return getentUsage(ctx, "getent: wrong number of arguments");
    if (db !== "passwd" && db !== "group") return getentUsage(ctx, `Unknown database: ${db}`);
    const sh = ctx.shell;
    const acc = accounts(sh.fs);
    if (!keys.length) {
      ctx.out(sh.fs.lstat(`/etc/${db}`)?.content ?? "");
      return 0;
    }
    let status = 0;
    for (const key of keys) {
      const line = db === "passwd" ? acc.user(key)?.line : acc.groupEntry(key)?.line;
      if (line) ctx.out(`${line}\n`);
      else status = 2;
    }
    return status;
  },
};

export const ACCOUNTS: Command[] = [id, groups, getent];
