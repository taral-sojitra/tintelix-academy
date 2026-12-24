import { pathNote, type Part } from "../args";
import type { Node } from "../fs";
import { fnmatch } from "../glob";
import { accounts } from "../users";
import { sayError } from "./basic";
import type { Command } from "./types";

/** A file find is looking at: its path as find prints it, the node (links not followed) and its depth. */
type Visit = { path: string; node: Node; depth: number };
type Expr =
  | { op: "and" | "or"; left: Expr; right: Expr }
  | { op: "not"; expr: Expr }
  | { op: "test"; test: (v: Visit) => boolean }
  | { op: "action"; act: (v: Visit) => boolean };

class FindError extends Error {}

const TESTS: Record<string, string> = {
  "-name": "the file's name matches a pattern",
  "-iname": "the name matches a pattern, ignoring case",
  "-path": "the whole path matches a pattern",
  "-wholename": "the whole path matches a pattern",
  "-type": "the kind: f file, d folder, l link",
  "-size": "the size: +N bigger, -N smaller; k, M, G or c for bytes",
  "-mtime": "days since it changed: +N more, -N fewer",
  "-mmin": "minutes since it changed: +N more, -N fewer",
  "-newer": "changed more recently than this file",
  "-user": "owned by this user",
  "-group": "in this group",
  "-maxdepth": "go no more than this many folders down",
  "-mindepth": "skip what's fewer than this many folders down",
};
const NO_ARG: Record<string, string> = { "-empty": "an empty file or folder", "-print": "print the path", "-delete": "delete it: there's no undo", "-depth": "a folder's contents before the folder", "-true": "always true", "-false": "always false" };
const OPERATORS: Record<string, string> = { "!": "not", "-not": "not", "-a": "and", "-and": "and", "-o": "or", "-or": "or", "(": "group", ")": "end of group" };
const isExprStart = (w: string) => w.startsWith("-") || w === "(" || w === "!";
const baseName = (p: string) => (p === "/" ? "/" : (p.replace(/\/+$/, "").split("/").pop() ?? p));
const within = (folder: string, name: string) => (folder.endsWith("/") ? `${folder}${name}` : `${folder}/${name}`);

/** find's words in the breakdown: paths, tests and their values, operators, and the command an -exec runs. */
function findLabels(words: string[], ctx: { cwd: string; home: string }): Part[] {
  const part = (text: string, label: string, note: string, role: Part["role"] = "operand"): Part => ({ text, role, label, note });
  const out: Part[] = [];
  let i = 0;
  for (; i < words.length && !isExprStart(words[i]!); i++) out.push(part(words[i]!, "path", pathNote(words[i]!, ctx)));
  for (; i < words.length; i++) {
    const w = words[i]!;
    if (TESTS[w] !== undefined) {
      out.push(part(w, "test", TESTS[w]!, "option"));
      if (words[i + 1] !== undefined) out.push(part(words[++i]!, w === "-name" || w === "-iname" || w === "-path" ? "pattern" : "value", "for " + w));
    } else if (NO_ARG[w] !== undefined) out.push(part(w, w === "-print" || w === "-delete" ? "action" : "test", NO_ARG[w]!, "option"));
    else if (OPERATORS[w] !== undefined) out.push(part(w, "operator", OPERATORS[w]!, "operator"));
    else if (w === "-exec") {
      out.push(part(w, "action", "run a command on each match", "option"));
      let first = true;
      for (i++; i < words.length; i++) {
        const x = words[i]!;
        const plain = x.replace(/^\\/, "").replace(/^'(.*)'$/, "$1");
        if (plain === ";" || (plain === "+" && words[i - 1] === "{}")) {
          out.push(part(x, "end", plain === ";" ? "end of the command: run it once per match" : "end of the command: run it once, with every match", "operator"));
          break;
        }
        out.push(x === "{}" ? part(x, "each match", "replaced by each path find keeps") : part(x, first ? "command" : "argument", first ? "the command to run" : "", first ? "command" : "operand"));
        first = false;
      }
    } else out.push(part(w, "argument", "", "operand"));
  }
  return out;
}

const find: Command = {
  name: "find",
  summary: "searches a folder tree for files by name, kind, size or age",
  spec: { raw: true, labels: findLabels },
  run(ctx, _flags, words) {
    const sh = ctx.shell;
    const who = sh.who();
    const acc = accounts(sh.fs);
    let i = 0;
    const paths: string[] = [];
    for (; i < words.length && !isExprStart(words[i]!); i++) paths.push(words[i]!);
    if (!paths.length) paths.push(".");
    let maxDepth = Infinity;
    let minDepth = 0;
    let depthFirst = false;
    let hasAction = false;
    let trouble = false;
    const batches: { argv: string[]; paths: string[] }[] = [];

    const fail = (message: string): never => {
      throw new FindError(message);
    };
    const arg = (name: string) => {
      const v = words[i++];
      if (v === undefined) fail(`find: missing argument to \`${name}'`);
      return v!;
    };
    /** A +N / -N / N comparison against an amount. */
    const compare = (text: string, bad: string): ((n: number) => boolean) => {
      const m = /^([+-]?)(\d+)$/.exec(text);
      if (!m) return fail(bad);
      const n = Number(m[2]);
      return m[1] === "+" ? (x) => x > n : m[1] === "-" ? (x) => x < n : (x) => x === n;
    };

    const primary = (): Expr => {
      const w = words[i];
      if (w === undefined) return fail("find: invalid expression");
      i++;
      if (w === "(") {
        const e = or();
        if (words[i] !== ")") fail("find: invalid expression; I was expecting to find a ')' somewhere but did not see one.");
        i++;
        return e;
      }
      const test = (t: (v: Visit) => boolean): Expr => ({ op: "test", test: t });
      switch (w) {
        case "-name":
        case "-iname": {
          const p = arg(w);
          return test((v) => fnmatch(p, baseName(v.path), { period: false, pathname: false, fold: w === "-iname" }));
        }
        case "-path":
        case "-wholename": {
          const p = arg(w);
          return test((v) => fnmatch(p, v.path, { period: false, pathname: false }));
        }
        case "-type": {
          const t = arg(w);
          if (!/^[fdlcbps]$/.test(t)) fail(`find: Unknown argument to -type: ${t}`);
          return test((v) => (v.node.device ? "c" : v.node.kind === "dir" ? "d" : v.node.kind === "link" ? "l" : "f") === t);
        }
        case "-size": {
          const s = arg(w);
          const m = /^([+-]?\d+)([bcwkMG]?)$/.exec(s);
          if (!m) fail(/^[+-]?\d+(.)$/.test(s) ? `find: invalid -size type \`${s.slice(-1)}'` : `find: Invalid argument \`${s}' to -size`);
          const unit = { "": 512, b: 512, c: 1, w: 2, k: 1024, M: 1024 ** 2, G: 1024 ** 3 }[m![2] as "" | "b" | "c" | "w" | "k" | "M" | "G"];
          const cmp = compare(m![1]!, "");
          // find rounds a size up to whole units: a 137-byte file is 1k, so -size -1k finds nothing.
          return test((v) => cmp(Math.ceil(sh.fs.size(v.node) / unit)));
        }
        case "-mtime":
        case "-mmin": {
          const t = arg(w);
          const cmp = compare(t, `find: invalid argument \`${t}' to \`${w}'`);
          const unit = w === "-mtime" ? 86400 : 60;
          return test((v) => cmp(Math.floor((sh.now - v.node.mtime) / unit)));
        }
        case "-newer": {
          const f = arg(w);
          const ref = sh.fs.lookup(sh.resolve(f), who);
          if (!ref.ok) fail(`find: ‘${f}’: No such file or directory`);
          const t = (ref as { node: Node }).node.mtime;
          return test((v) => v.node.mtime > t);
        }
        case "-user": {
          const u = arg(w);
          const uid = acc.user(u)?.uid;
          if (uid === undefined) fail(`find: ‘${u}’ is not the name of a known user`);
          return test((v) => v.node.uid === uid);
        }
        case "-group": {
          const g = arg(w);
          const gid = acc.groupEntry(g)?.gid;
          if (gid === undefined) fail(`find: ‘${g}’ is not the name of an existing group`);
          return test((v) => v.node.gid === gid);
        }
        case "-empty":
          return test((v) => (v.node.kind === "dir" ? v.node.children!.size === 0 : v.node.kind === "file" && !v.node.device && sh.fs.size(v.node) === 0));
        case "-maxdepth":
        case "-mindepth": {
          const d = arg(w);
          if (!/^\d+$/.test(d)) fail(`find: Expected a positive decimal integer argument to ${w}, but got ‘${d}’`);
          if (w === "-maxdepth") maxDepth = Number(d);
          else minDepth = Number(d);
          return test(() => true);
        }
        case "-depth":
          depthFirst = true;
          return test(() => true);
        case "-true":
          return test(() => true);
        case "-false":
          return test(() => false);
        case "-print":
          hasAction = true;
          return { op: "action", act: (v) => (ctx.out(`${v.path}\n`), true) };
        case "-delete":
          hasAction = true;
          depthFirst = true;
          return {
            op: "action",
            act: (v) => {
              const r = sh.fs.remove(sh.resolve(v.path), who, sh.now, { dir: v.node.kind === "dir" });
              if (r.ok) return true;
              sayError(ctx, `find: cannot delete ‘${v.path}’: `, r.error);
              trouble = true;
              return false;
            },
          };
        case "-exec": {
          hasAction = true;
          const argv: string[] = [];
          for (;;) {
            const x = words[i];
            if (x === undefined) fail("find: missing argument to `-exec'");
            i++;
            if (x === ";") break;
            if (x === "+" && argv.at(-1) === "{}") {
              const batch = { argv: argv.slice(0, -1), paths: [] as string[] };
              batches.push(batch);
              return { op: "action", act: (v) => (batch.paths.push(v.path), true) };
            }
            argv.push(x!);
          }
          if (!argv.length) fail("find: missing argument to `-exec'");
          return {
            op: "action",
            act: (v) => {
              const status = sh.runProgram(
                argv.map((a) => a.replaceAll("{}", v.path)),
                ctx,
              );
              if (status === null) ctx.err(`find: ‘${argv[0]}’: No such file or directory\n`);
              return status === 0;
            },
          };
        }
        default:
          if (w.startsWith("-") && w.length > 1) fail(`find: unknown predicate \`${w}'`);
          if (w === ")") fail("find: you have too many ')'");
          {
            // The word before this one was the predicate's value, so the predicate is two back.
            const before = words[i - 3];
            fail(`find: paths must precede expression: \`${w}'${before && /^-(i?name|path|wholename)$/.test(before) ? `\nfind: possible unquoted pattern after predicate \`${before}'?` : ""}`);
          }
      }
      return fail("find: invalid expression");
    };
    const not = (): Expr => {
      if (words[i] === "!" || words[i] === "-not") {
        i++;
        return { op: "not", expr: not() };
      }
      return primary();
    };
    const and = (): Expr => {
      let left = not();
      while (i < words.length && words[i] !== "-o" && words[i] !== "-or" && words[i] !== ")") {
        if (words[i] === "-a" || words[i] === "-and") i++;
        left = { op: "and", left, right: not() };
      }
      return left;
    };
    const or = (): Expr => {
      let left = and();
      while (words[i] === "-o" || words[i] === "-or") {
        i++;
        left = { op: "or", left, right: and() };
      }
      return left;
    };

    let expr: Expr = { op: "test", test: () => true };
    try {
      if (i < words.length) {
        expr = or();
        if (i < words.length) fail(words[i] === ")" ? "find: you have too many ')'" : "find: invalid expression");
      }
    } catch (e) {
      if (!(e instanceof FindError)) throw e;
      ctx.err(`${e.message}\n`);
      return 1;
    }
    const evaluate = (e: Expr, v: Visit): boolean => {
      switch (e.op) {
        case "and":
          return evaluate(e.left, v) && evaluate(e.right, v);
        case "or":
          return evaluate(e.left, v) || evaluate(e.right, v);
        case "not":
          return !evaluate(e.expr, v);
        case "test":
          return e.test(v);
        case "action":
          return e.act(v);
      }
    };
    const keep = (v: Visit) => {
      if (v.depth < minDepth) return;
      // With no action, find prints whatever the expression keeps.
      if (evaluate(expr, v) && !hasAction) ctx.out(`${v.path}\n`);
    };

    const walk = (path: string, node: Node, depth: number) => {
      const v = { path, node, depth };
      if (!depthFirst) keep(v);
      if (node.kind === "dir" && depth < maxDepth) {
        const listed = sh.fs.list(sh.resolve(path), who);
        if (!listed.ok) {
          ctx.err(`find: ‘${path}’: Permission denied\n`);
          trouble = true;
        } else for (const [name, child] of listed.entries) walk(within(path, name), child, depth + 1);
      }
      if (depthFirst) keep(v);
    };
    for (const p of paths) {
      const found = sh.fs.lookup(sh.resolve(p), who, false);
      if (!found.ok) {
        sayError(ctx, `find: ‘${p}’: `, found.error);
        trouble = true;
        continue;
      }
      walk(p, found.node, 0);
    }
    for (const b of batches) {
      if (!b.paths.length) continue;
      const status = sh.runProgram([...b.argv, ...b.paths], ctx);
      if (status === null) ctx.err(`find: ‘${b.argv[0]}’: No such file or directory\n`);
      if (status !== 0) trouble = true;
    }
    return trouble ? 1 : 0;
  },
};

export const FIND: Command[] = [find];
