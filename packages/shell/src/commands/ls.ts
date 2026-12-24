import { pathNote } from "../args";
import { byName, modeString, type Node } from "../fs";
import { columns, humanSize, lsDate, needsQuote, quoteName } from "../format";
import { accounts } from "../users";
import type { Command, CommandContext } from "./types";

/** unknown: in a folder dev may read but not enter, so ls has its name but nothing else. */
type Entry = { name: string; node: Node; unknown?: boolean };

const isHidden = (name: string) => name.startsWith(".");
const blocks = (node: Node, size: number) => (node.kind === "dir" ? 4 : node.kind === "link" || size === 0 ? 0 : Math.ceil(size / 4096) * 4);
const links = (node: Node) => (node.kind === "dir" ? 2 + [...node.children!.values()].filter((c) => c.kind === "dir").length : 1);

function suffix(node: Node, classify: boolean): string {
  if (!classify) return "";
  if (node.kind === "dir") return "/";
  if (node.kind === "link") return "@";
  return node.mode & 0o111 ? "*" : "";
}

/** GNU's orders: by name, newest first with -t, largest first with -S (ties by name), all turned round by -r. */
function order<T extends Entry>(entries: T[], flags: Set<string>, size: (n: Node) => number): T[] {
  const key = flags.has("S") ? (e: T) => -size(e.node) : flags.has("t") ? (e: T) => -e.node.mtime : null;
  const sorted = [...entries].sort((a, b) => (key ? key(a) - key(b) : 0) || byName(a.name, b.name));
  return flags.has("r") ? sorted.reverse() : sorted;
}

/** Names as the terminal shows them: quoted where a shell would split them, with a space before the rest to keep them lined up. */
function shown(ctx: CommandContext, entries: Entry[], classify: boolean, align: boolean): string[] {
  const quote = ctx.tty && align && entries.some((e) => needsQuote(e.name));
  return entries.map((e) => (ctx.tty ? (quote && !needsQuote(e.name) ? ` ${e.name}` : quoteName(e.name)) : e.name) + suffix(e.node, classify));
}

function print(ctx: CommandContext, entries: Entry[], flags: Set<string>, total: boolean) {
  const sh = ctx.shell;
  // GNU pads unquoted names with a space only where they line up in columns: the grid and -l, not -1.
  const names = shown(ctx, entries, flags.has("F"), flags.has("l") || !flags.has("1"));
  if (!flags.has("l")) {
    ctx.out(ctx.tty && !flags.has("1") ? columns(names) : names.map((n) => `${n}\n`).join(""));
    return;
  }
  const acc = accounts(sh.fs);
  const rows = entries.map((e, i) => {
    const size = sh.fs.size(e.node);
    if (e.unknown) return { mode: `${modeString(e.node)[0]}?????????`, links: "?", owner: "?", group: "?", size: "?", blocks: 0, date: "?".padStart(12), name: names[i]! };
    return {
      mode: modeString(e.node),
      links: String(links(e.node)),
      owner: acc.name(e.node.uid),
      group: acc.group(e.node.gid),
      size: e.node.device ? "1, 3" : flags.has("h") ? humanSize(size) : String(size),
      blocks: blocks(e.node, size),
      date: lsDate(e.node.mtime, sh.now),
      name: names[i]! + (e.node.kind === "link" ? ` -> ${e.node.target}` : ""),
    };
  });
  const w = (k: "links" | "owner" | "group" | "size") => Math.max(0, ...rows.map((r) => r[k].length));
  const [lw, ow, gw, sw] = [w("links"), w("owner"), w("group"), w("size")];
  if (total) {
    const sum = rows.reduce((s, r) => s + r.blocks, 0);
    ctx.out(`total ${flags.has("h") ? humanSize(sum * 1024) : sum}\n`);
  }
  for (const r of rows) ctx.out(`${r.mode} ${r.links.padStart(lw)} ${r.owner.padEnd(ow)} ${r.group.padEnd(gw)} ${r.size.padStart(sw)} ${r.date} ${r.name}\n`);
}

export const ls: Command = {
  name: "ls",
  summary: "lists what's in a folder",
  spec: {
    flags: {
      a: "all: include hidden names, those starting with a dot, and . and ..",
      A: "almost all: hidden names too, without . and ..",
      l: "long format: type and permissions, links, owner, group, size and date",
      h: "human-readable sizes, like 4.0K, with -l",
      d: "the folder itself, not what's in it",
      "1": "one name per line",
      F: "mark kinds: / after folders, * after programs, @ after links",
      t: "newest first, by the time each was last changed",
      S: "largest first",
      r: "reverse the order",
      R: "every folder below too, each under its own header",
    },
    long: { all: "a", "almost-all": "A", "human-readable": "h", directory: "d", classify: "F", reverse: "r", recursive: "R" },
    operand: { label: "path", note: pathNote },
  },
  run(ctx, flags, operands) {
    const sh = ctx.shell;
    const who = sh.who();
    let status = 0;
    const files: Entry[] = [];
    const dirs: (Entry & { abs: string })[] = [];
    for (const name of operands.length ? operands : ["."]) {
      const abs = sh.resolve(name);
      const self = sh.fs.lookup(abs, who, false);
      if (!self.ok) {
        ctx.err(`ls: cannot access '${name}': ${self.error.code === "EACCES" ? "Permission denied" : self.error.code === "ENOTDIR" ? "Not a directory" : "No such file or directory"}\n`);
        if (self.error.denial) ctx.note(sh.explain(self.error.denial));
        status = 2;
        continue;
      }
      // A link given by name is listed as itself with -l or -d; otherwise ls follows it, as GNU does.
      const keepLink = self.node.kind === "link" && (flags.has("l") || flags.has("d"));
      const target = keepLink ? self : sh.fs.lookup(abs, who);
      if (!target.ok) {
        ctx.err(`ls: cannot access '${name}': No such file or directory\n`);
        status = 2;
        continue;
      }
      if (target.node.kind === "dir" && !flags.has("d")) dirs.push({ name, node: target.node, abs });
      else files.push({ name, node: target.node });
    }
    const size = (n: Node) => sh.fs.size(n);
    const recursive = flags.has("R");
    const headers = files.length + dirs.length > 1 || status !== 0 || recursive;
    if (files.length) print(ctx, order(files, flags, size), flags, false);
    let printed = files.length > 0;
    const listDir = (shownName: string, abs: string) => {
      if (printed) ctx.out("\n");
      printed = true;
      if (headers) ctx.out(`${shownName}:\n`);
      const listed = sh.fs.list(abs, who);
      if (!listed.ok) {
        ctx.err(`ls: cannot open directory '${shownName}': Permission denied\n`);
        if (listed.error.denial) ctx.note(sh.explain(listed.error.denial));
        status = 2;
        return;
      }
      const entries: Entry[] = listed.entries.filter(([n]) => flags.has("a") || flags.has("A") || !isHidden(n)).map(([name, node]) => ({ name, node }));
      if (flags.has("a")) {
        const parent = sh.fs.lstat(sh.fs.normalize(listed.real, ".."))!; // .. of a real path: its parent folder
        entries.push({ name: ".", node: sh.fs.lstat(listed.real)! }, { name: "..", node: parent });
      }
      // Reading a folder gives its names; their details need x on it too. Without it, -l has only question marks.
      if (flags.has("l") && !sh.fs.can(sh.fs.lstat(listed.real)!, who, "exec")) {
        for (const e of order(entries, flags, size)) {
          ctx.err(`ls: cannot access '${shownName.endsWith("/") ? shownName : `${shownName}/`}${e.name}': Permission denied\n`);
          e.unknown = true;
        }
        status = Math.max(status, 1);
      }
      const sorted = order(entries, flags, size);
      print(ctx, sorted, flags, true);
      if (!recursive) return;
      for (const e of sorted) {
        if (e.node.kind !== "dir" || e.name === "." || e.name === "..") continue;
        listDir(shownName.endsWith("/") ? `${shownName}${e.name}` : `${shownName}/${e.name}`, `${listed.real === "/" ? "" : listed.real}/${e.name}`);
      }
    };
    for (const d of order(dirs, flags, size)) listDir(d.name, d.abs);
    return status;
  },
};

