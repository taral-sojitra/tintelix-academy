/**
 * tree, once it's installed: tree 2.1.1's drawing with the C.UTF-8 locale's line characters, hidden names left out
 * unless -a, folders only with -d, -L to stop at a depth, and the count of folders (the one named included) and files.
 */
import { byName } from "../fs";
import type { Command } from "./types";

const tree: Command = {
  name: "tree",
  summary: "draws a folder and everything inside it as a tree",
  spec: {
    flags: { a: "show hidden files too", d: "folders only", f: "show each name's full path" },
    values: { L: "how many levels down to go" },
    operand: { label: "folder", note: () => "the folder to draw (the one you're in if none)" },
  },
  run(ctx, flags, operands, values) {
    const sh = ctx.shell;
    const who = sh.who();
    const depth = values.has("L") ? Number(values.get("L")) : Infinity;
    if (values.has("L") && !(depth > 0)) {
      ctx.err("tree: Invalid level, must be greater than 0.\n");
      return 1;
    }
    let dirs = 0;
    let files = 0;
    let status = 0;
    const out: string[] = [];
    const walk = (abs: string, shown: string, prefix: string, level: number) => {
      const listed = sh.fs.list(abs, who);
      if (!listed.ok) return;
      const entries = listed.entries.filter(([n, node]) => (flags.has("a") || !n.startsWith(".")) && (!flags.has("d") || node.kind === "dir" || (node.kind === "link" && sh.fs.lookup(`${abs}/${n}`, who).ok && sh.fs.lookup(`${abs}/${n}`, who).ok))).sort(([a], [b]) => byName(a, b));
      entries.forEach(([n, node], k) => {
        const last = k === entries.length - 1;
        const path = `${abs === "/" ? "" : abs}/${n}`;
        const label = flags.has("f") ? `${shown}/${n}` : n;
        const target = node.kind === "link" ? sh.fs.lookup(path, who) : null;
        const isDir = node.kind === "dir" || (target?.ok && target.node.kind === "dir");
        if (node.kind === "link") out.push(`${prefix}${last ? "└── " : "├── "}${label} -> ${node.target}`);
        else out.push(`${prefix}${last ? "└── " : "├── "}${label}`);
        if (isDir) {
          dirs++;
          if (node.kind === "dir" && level < depth) {
            if (!sh.fs.list(path, who).ok) out[out.length - 1] += "  [error opening dir]";
            else walk(path, `${shown}/${n}`, `${prefix}${last ? "    " : "│   "}`, level + 1);
          }
        } else files++;
      });
    };
    for (const arg of operands.length ? operands : ["."]) {
      const abs = sh.resolve(arg);
      const found = sh.fs.lookup(abs, who);
      if (!found.ok || found.node.kind !== "dir") {
        out.push(`${arg}  [error opening dir]`);
        status = 2;
        continue;
      }
      out.push(arg);
      dirs++;
      if (!sh.fs.list(found.real, who).ok) {
        out[out.length - 1] += "  [error opening dir]";
        continue;
      }
      walk(found.real, arg, "", 1);
    }
    const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
    if (status) dirs = Math.max(0, dirs);
    ctx.out(`${out.join("\n")}\n\n${plural(status && !operands.some((a) => sh.fs.lookup(sh.resolve(a), who).ok) ? 0 : dirs, "directory", "directories")}${flags.has("d") ? "" : `, ${plural(files, "file", "files")}`}\n`);
    return status;
  },
};

export const TREE: Command[] = [tree];
