/**
 * Variables and what a name means: export, unset, declare, type, hash, alias and unalias, source and ., printf,
 * and the programs env and printenv. Output and errors follow bash 5.2 and coreutils as captured on Ubuntu 24.04.
 */
import { parseScript } from "../parse";
import type { Shell } from "../shell";
import type { Command, CommandContext } from "./types";

const IS_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const KEYWORDS = new Set(["if", "then", "else", "elif", "fi", "case", "esac", "for", "select", "while", "until", "do", "done", "in", "function", "time", "{", "}", "!", "[[", "]]", "coproc"]);

const fail = (ctx: CommandContext, text: string, status = 1) => {
  ctx.err(`${ctx.shell.errName()}: ${text}\n`);
  return status;
};

/** A value as declare -p shows it: in double quotes, with " \ $ and ` escaped. */
export const declared = (v: string) => `"${v.replace(/[\\"$`]/g, "\\$&")}"`;

/** NAME or NAME=value from export, declare and readonly; null for an invalid name. */
function nameValue(w: string): { name: string; value?: string; append?: boolean } | null {
  const m = /^([^=+]*)(\+?)(?:=([\s\S]*))?$/.exec(w);
  if (!m || !IS_NAME.test(m[1]!)) return null;
  if (!w.includes("=")) return { name: m[1]! };
  return { name: m[1]!, value: m[3] ?? "", append: m[2] === "+" };
}

const exporter: Command = {
  name: "export",
  summary: "marks variables so programs started from this shell see them: export NAME=value",
  builtin: true,
  raw: true,
  usage: "export [-fn] [name[=value] ...] or export -p",
  spec: { permute: false, operand: { label: "name=value", note: () => "a variable to hand to programs you start" } },
  run(ctx, _flags, words) {
    const sh = ctx.shell;
    let unexport = false;
    const names: string[] = [];
    for (const w of words) {
      if (w === "-p") continue;
      if (w === "-n") unexport = true;
      else if (w === "-f") return fail(ctx, "export: -f: this practice shell doesn't export functions");
      else if (/^-./.test(w)) return fail(ctx, `export: ${w}: invalid option\nexport: usage: ${exporter.usage}`, 2);
      else names.push(w);
    }
    if (!names.length) {
      ctx.out(
        [...sh.exported]
          .sort()
          .map((n) => (sh.env.has(n) ? `declare -x ${n}=${declared(sh.env.get(n)!)}\n` : `declare -x ${n}\n`))
          .join(""),
      );
      return 0;
    }
    let status = 0;
    for (const w of names) {
      const nv = nameValue(w);
      if (!nv) {
        status = fail(ctx, `export: \`${w}': not a valid identifier`);
        continue;
      }
      if (nv.value !== undefined) sh.setVar(nv.name, nv.append ? (sh.env.get(nv.name) ?? "") + nv.value : nv.value);
      if (unexport) sh.exported.delete(nv.name);
      else sh.exported.add(nv.name);
    }
    return status;
  },
};

const unset: Command = {
  name: "unset",
  summary: "removes variables (or with -f, functions)",
  builtin: true,
  raw: true,
  usage: "unset [-f] [-v] [-n] [name ...]",
  spec: { permute: false, operand: { label: "name" } },
  run(ctx, _flags, words) {
    const sh = ctx.shell;
    let functions = false;
    let status = 0;
    for (const w of words) {
      if (w === "-f") functions = true;
      else if (w === "-v") functions = false;
      else if (/^-./.test(w)) return fail(ctx, `unset: ${w}: invalid option\nunset: usage: ${unset.usage}`, 2);
      else if (functions) sh.functions.delete(w);
      else if (!IS_NAME.test(w)) status = fail(ctx, `unset: \`${w}': not a valid identifier`);
      else if (sh.readonly.has(w)) status = fail(ctx, `unset: ${w}: cannot unset: readonly variable`);
      else {
        sh.env.delete(w);
        if (!sh.functions.has(w) || !functions) sh.exported.delete(w);
        if (w === "PATH") sh.hash.clear();
      }
    }
    return status;
  },
};

function declarer(name: "declare" | "typeset" | "readonly"): Command {
  return {
    name,
    summary: name === "readonly" ? "makes variables unchangeable" : "sets variables with attributes (-x exported) or shows them with -p",
    builtin: true,
    raw: true,
    usage: name === "readonly" ? "readonly [-aAf] [name[=value] ...] or readonly -p" : `${name} [-aAfFgiIlnrtux] [name[=value] ...] or ${name} -p [-aAfFilnrtux] [name ...]`,
    spec: { permute: false, operand: { label: "name=value" } },
    run(ctx, _flags, words) {
      const sh = ctx.shell;
      const flags = new Set<string>(name === "readonly" ? ["r"] : []);
      let print = false;
      const names: string[] = [];
      for (const w of words) {
        if (/^[-+][a-zA-Z]+$/.test(w)) {
          for (const c of w.slice(1)) {
            if (c === "p") print = true;
            else if ("xrigf".includes(c)) flags.add(w[0] === "+" ? `-${c}` : c);
            else if ("aA".includes(c)) {
              ctx.note("This practice shell's bash has no arrays: keep one value per variable.");
              return 1;
            } else return fail(ctx, `${name}: -${c}: invalid option\n${name}: usage: ${this.usage}`, 2);
          }
        } else names.push(w);
      }
      const show = (n: string) => {
        const attrs = `${sh.readonly.has(n) ? "r" : ""}${sh.exported.has(n) ? "x" : ""}` || "-";
        return sh.env.has(n) ? `declare -${attrs} ${n}=${declared(sh.env.get(n)!)}\n` : `declare -${attrs} ${n}\n`;
      };
      if (print || !names.length) {
        if (!names.length) {
          const all = [...new Set([...sh.env.keys(), ...sh.exported])].sort().filter((n) => (flags.has("x") ? sh.exported.has(n) : flags.has("r") ? sh.readonly.has(n) : true));
          ctx.out(all.map(show).join(""));
          return 0;
        }
        let status = 0;
        for (const n of names) {
          if (sh.env.has(n) || sh.exported.has(n)) ctx.out(show(n));
          else status = fail(ctx, `declare: ${n}: not found`);
        }
        return status;
      }
      let status = 0;
      for (const w of names) {
        const nv = nameValue(w);
        if (!nv) {
          status = fail(ctx, `${name}: \`${w}': not a valid identifier`);
          continue;
        }
        if (sh.readonly.has(nv.name) && nv.value !== undefined) {
          status = fail(ctx, `${name}: ${nv.name}: readonly variable`);
          continue;
        }
        if (nv.value !== undefined) sh.setVar(nv.name, nv.append ? (sh.env.get(nv.name) ?? "") + nv.value : nv.value);
        else if (!sh.env.has(nv.name) && !flags.has("x")) sh.env.set(nv.name, "");
        if (flags.has("x")) sh.exported.add(nv.name);
        if (flags.has("-x")) sh.exported.delete(nv.name);
        if (flags.has("r")) sh.readonly.add(nv.name);
        // A declare inside a function makes the variable local to it, as bash does.
        const scope = name !== "readonly" ? sh.locals.at(-1) : undefined;
        if (scope && !scope.has(nv.name)) scope.set(nv.name, { value: undefined, exported: false });
      }
      return status;
    },
  };
}

/** What a function looks like when bash prints it: name, the braces on their own lines, the body indented. */
function functionText(sh: Shell, name: string): string {
  const fn = sh.functions.get(name)!;
  const text = fn.text;
  const open = text.indexOf("{");
  const close = text.lastIndexOf("}");
  const body = open >= 0 && close > open ? text.slice(open + 1, close) : "";
  const parsed = parseScript(body);
  const lines = parsed.ok
    ? parsed.items.map((item) => {
        const s = item.pipeline[0];
        const start = s && "start" in s ? s.start : 0;
        const end = item.pipeline.at(-1) && "end" in item.pipeline.at(-1)! ? (item.pipeline.at(-1) as { end: number }).end : body.length;
        return body.slice(start, end).trim();
      })
    : body.split(/[;\n]/).map((l) => l.trim());
  return `${name} () \n{ \n${lines
    .filter(Boolean)
    .map((l) => `    ${l}`)
    .join("\n")}\n}\n`;
}

const type: Command = {
  name: "type",
  summary: "says what a name runs: an alias, a keyword, a function, a builtin or a file",
  builtin: true,
  raw: true,
  usage: "type [-afptP] name [name ...]",
  spec: { permute: false, operand: { label: "name", note: () => "a command name" } },
  run(ctx, _flags, words) {
    const sh = ctx.shell;
    let mode: "" | "t" | "p" | "P" = "";
    let all = false;
    const names: string[] = [];
    for (const w of words) {
      if (/^-[afptP]+$/.test(w)) {
        for (const c of w.slice(1)) {
          if (c === "a") all = true;
          else if (c !== "f") mode = c as "t" | "p" | "P";
        }
      } else if (/^-./.test(w)) return fail(ctx, `type: ${w}: invalid option\ntype: usage: ${type.usage}`, 2);
      else names.push(w);
    }
    let status = 0;
    for (const n of names) {
      const found: { kind: "alias" | "keyword" | "function" | "builtin" | "file"; text: string }[] = [];
      if (mode !== "P") {
        if (sh.aliases.has(n) && sh.interactive()) found.push({ kind: "alias", text: `${n} is aliased to \`${sh.aliases.get(n)}'\n` });
        if (KEYWORDS.has(n)) found.push({ kind: "keyword", text: `${n} is a shell keyword\n` });
        if (sh.functions.has(n)) found.push({ kind: "function", text: `${n} is a function\n${functionText(sh, n)}` });
        if (sh.isBuiltin(n)) found.push({ kind: "builtin", text: `${n} is a shell builtin\n` });
      }
      const hashed = sh.hash.get(n);
      const paths = n.includes("/") ? (sh.fs.lookup(sh.resolve(n), sh.who()).ok ? [n] : []) : sh.findPrograms(n);
      if (hashed && !all) {
        hashed.hits++;
        found.push({ kind: "file", text: `${n} is hashed (${hashed.path})\n` });
      } else for (const p of all ? paths : paths.slice(0, 1)) found.push({ kind: "file", text: `${n} is ${p}\n` });
      const shown = all ? found : found.slice(0, 1);
      if (mode === "P" || mode === "p") {
        const file = hashed?.path ?? paths[0];
        if (mode === "P" || !shown.length || shown[0]!.kind === "file") {
          if (file) ctx.out(`${all ? paths.join("\n") : file}\n`);
          else status = 1;
        }
        continue;
      }
      if (!shown.length) {
        if (mode !== "t") fail(ctx, `type: ${n}: not found`);
        status = 1;
        continue;
      }
      for (const f of shown) ctx.out(mode === "t" ? `${f.kind}\n` : f.text);
    }
    return status;
  },
};

const hash: Command = {
  name: "hash",
  summary: "lists where bash found the programs it ran (-r forgets them)",
  builtin: true,
  raw: true,
  usage: "hash [-lr] [-p pathname] [-dt] [name ...]",
  spec: { permute: false, operand: { label: "name" } },
  run(ctx, _flags, words) {
    const sh = ctx.shell;
    if (words.includes("-r")) {
      sh.hash.clear();
      return 0;
    }
    let status = 0;
    for (const n of words.filter((w) => !w.startsWith("-"))) {
      const path = sh.findPrograms(n)[0];
      if (!path) status = fail(ctx, `hash: ${n}: not found`);
      else sh.hash.set(n, { path, hits: 0 });
    }
    if (words.length) return status;
    if (!sh.hash.size) {
      ctx.out("hash: hash table empty\n");
      return 0;
    }
    ctx.out(`hits\tcommand\n${[...sh.hash.values()].map((h) => `${String(h.hits).padStart(4)}\t${h.path}\n`).join("")}`);
    return 0;
  },
};

const alias: Command = {
  name: "alias",
  summary: "gives a command line a short name: alias ll='ls -alF'",
  builtin: true,
  raw: true,
  usage: "alias [-p] [name[=value] ... ]",
  spec: { permute: false, operand: { label: "name=value" } },
  run(ctx, _flags, words) {
    const sh = ctx.shell;
    const q = (v: string) => `'${v.replace(/'/g, "'\\''")}'`;
    const names = words.filter((w) => w !== "-p");
    if (!names.length) {
      ctx.out(
        [...sh.aliases.entries()]
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .map(([n, v]) => `alias ${n}=${q(v)}\n`)
          .join(""),
      );
      return 0;
    }
    let status = 0;
    for (const w of names) {
      const eq = w.indexOf("=");
      if (eq < 0) {
        const v = sh.aliases.get(w);
        if (v === undefined) status = fail(ctx, `alias: ${w}: not found`);
        else ctx.out(`alias ${w}=${q(v)}\n`);
        continue;
      }
      const n = w.slice(0, eq);
      if (!n || /[\s/$`=|&;()<>'"]/.test(n)) {
        status = fail(ctx, `alias: \`${n}': invalid alias name`);
        continue;
      }
      sh.aliases.set(n, w.slice(eq + 1));
    }
    return status;
  },
};

const unalias: Command = {
  name: "unalias",
  summary: "removes an alias",
  builtin: true,
  raw: true,
  usage: "unalias [-a] name [name ...]",
  spec: { permute: false, operand: { label: "name" } },
  run(ctx, _flags, words) {
    const sh = ctx.shell;
    if (words.includes("-a")) {
      sh.aliases.clear();
      return 0;
    }
    if (!words.length) return fail(ctx, `unalias: usage: ${unalias.usage}`, 2);
    let status = 0;
    for (const w of words) if (!sh.aliases.delete(w)) status = fail(ctx, `unalias: ${w}: not found`);
    return status;
  },
};

function sourcer(name: "source" | "."): Command {
  return {
    name,
    summary: "runs a file's commands in this shell, so the variables it sets stay set",
    builtin: true,
    raw: true,
    usage: "source filename [arguments]",
    spec: { permute: false, operand: { label: "file", note: () => "the file whose commands to run here" } },
    run(ctx, _flags, words) {
      const sh = ctx.shell;
      const [file, ...args] = words;
      if (file === undefined) return fail(ctx, `${name}: filename argument required\n${name}: usage: ${name} filename [arguments]`, 2);
      // A name with no slash is looked for in PATH first, then in the folder you're in, as bash's sourcepath does.
      const where = file.includes("/") ? [file] : [...(sh.env.get("PATH") ?? "").split(":").filter(Boolean).map((d) => `${d}/${file}`), file];
      const who = sh.who();
      const path = where.find((p) => {
        const f = sh.fs.lookup(sh.resolve(p), who);
        return f.ok && f.node.kind === "file";
      });
      if (!path) return fail(ctx, `${file}: No such file or directory`);
      const read = sh.fs.read(sh.resolve(path), who);
      if (!read.ok) return fail(ctx, `${file}: ${read.error.code === "EACCES" ? "Permission denied" : "No such file or directory"}`);
      return sh.sourceText(read.content, file, args, ctx);
    },
  };
}

// ---- printf -------------------------------------------------------------------------------------------------------

/** Backslash escapes as printf's format and %b read them. */
function escapes(s: string, forB = false): { text: string; stop: boolean } {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c !== "\\" || i + 1 >= s.length) {
      out += c;
      continue;
    }
    const d = s[++i]!;
    const simple: Record<string, string> = { n: "\n", t: "\t", r: "\r", a: "\x07", b: "\b", f: "\f", v: "\v", e: "\x1b", E: "\x1b", "\\": "\\", '"': '"', "'": "'" };
    if (d in simple) out += simple[d];
    else if (d === "c" && forB) return { text: out, stop: true };
    else if (/[0-7]/.test(d) || (forB && d === "0")) {
      const m = /^[0-7]{1,3}/.exec(s.slice(forB && d === "0" ? i + 1 : i))!;
      out += String.fromCharCode(parseInt(m?.[0] || "0", 8));
      i += (forB && d === "0" ? 1 : 0) + (m?.[0].length ?? 1) - 1;
    } else if (d === "x" && /[0-9a-fA-F]/.test(s[i + 1] ?? "")) {
      const m = /^[0-9a-fA-F]{1,2}/.exec(s.slice(i + 1))!;
      out += String.fromCharCode(parseInt(m[0], 16));
      i += m[0].length;
    } else out += `\\${d}`;
  }
  return { text: out, stop: false };
}

/** printf FORMAT ARGS: the format used again while arguments remain, %s %d %i %u %f %e %g %x %X %o %c %b %q %%. */
export function printf(ctx: CommandContext, format: string, args: string[]): { text: string; status: number } {
  let text = "";
  let status = 0;
  let k = 0;
  const num = (s: string | undefined, float: boolean): number => {
    if (s === undefined || s === "") return 0;
    const t = s.trim();
    if (/^['"]./.test(t)) return t.codePointAt(1)!;
    const n = float ? Number(t) : /^[-+]?0[xX][0-9a-fA-F]+$/.test(t) ? parseInt(t, 16) : /^[-+]?0[0-7]+$/.test(t) ? parseInt(t, 8) : /^[-+]?\d+$/.test(t) ? Number(t) : NaN;
    if (Number.isNaN(n)) {
      ctx.err(`${ctx.shell.errName()}: printf: ${s}: invalid number\n`);
      status = 1;
      const lead = /^[-+]?\d+(\.\d*)?/.exec(t);
      return lead ? Number(lead[0]) : 0;
    }
    return n;
  };
  const once = () => {
    const re = /%([-+ 0#]*)(\*|\d+)?(?:\.(\*|\d*))?([sdiufeEgGxXocbq%])|\\(?:[0-7]{1,3}|x[0-9a-fA-F]{1,2}|.)|[^%\\]+|%|\\/g;
    let m: RegExpExecArray | null;
    let used = false;
    while ((m = re.exec(format))) {
      const tok = m[0];
      if (!tok.startsWith("%") || tok === "%") {
        text += tok.startsWith("\\") ? escapes(tok).text : tok;
        continue;
      }
      const [, flags = "", w, p, conv] = m;
      if (conv === "%") {
        text += "%";
        continue;
      }
      used = true;
      const width = w === "*" ? num(args[k++], false) : w ? Number(w) : 0;
      const prec = p === undefined ? undefined : p === "*" ? num(args[k++], false) : Number(p || 0);
      const arg = args[k++];
      let body: string;
      switch (conv) {
        case "s":
          body = arg ?? "";
          if (prec !== undefined) body = body.slice(0, prec);
          break;
        case "b": {
          const e = escapes(arg ?? "", true);
          body = e.text;
          break;
        }
        case "q":
          body = arg === undefined || arg === "" ? "''" : /^[A-Za-z0-9_@%+=:,./-]+$/.test(arg) ? arg : arg.replace(/([^A-Za-z0-9_@%+=:,./-])/g, "\\$1");
          break;
        case "c":
          body = (arg ?? "").slice(0, 1);
          break;
        case "d":
        case "i":
        case "u": {
          const n = Math.trunc(num(arg, false));
          body = String(Math.abs(n));
          if (prec !== undefined) body = body.padStart(prec, "0");
          body = (n < 0 ? "-" : flags.includes("+") ? "+" : flags.includes(" ") ? " " : "") + body;
          break;
        }
        case "x":
        case "X":
        case "o": {
          const n = Math.trunc(num(arg, false));
          body = (n >>> 0).toString(conv === "o" ? 8 : 16);
          if (conv === "X") body = body.toUpperCase();
          if (flags.includes("#") && n) body = (conv === "o" ? "0" : conv === "x" ? "0x" : "0X") + body;
          break;
        }
        default: {
          const n = num(arg, true);
          const digits = prec ?? 6;
          body = conv === "f" ? n.toFixed(digits) : conv === "e" || conv === "E" ? n.toExponential(digits).replace(/e([+-])(\d)$/, "e$10$2") : String(Number(n.toPrecision(digits || 1)));
          if (conv === "E") body = body.toUpperCase();
          if (n >= 0 && flags.includes("+")) body = `+${body}`;
        }
      }
      if (body.length < width) {
        if (flags.includes("-")) body = body.padEnd(width);
        else if (flags.includes("0") && /[diufeEgGxXo]/.test(conv!)) body = body.startsWith("-") || body.startsWith("+") ? body[0] + body.slice(1).padStart(width - 1, "0") : body.padStart(width, "0");
        else body = body.padStart(width);
      }
      text += body;
    }
    return used;
  };
  for (;;) {
    const used = once();
    if (!used || k >= args.length) break;
  }
  return { text, status };
}

const printfCmd: Command = {
  name: "printf",
  summary: "prints its words in a format: printf '%s has %d items\\n' shop 3",
  builtin: true,
  raw: true,
  usage: "printf [-v var] format [arguments]",
  spec: { permute: false, operand: { label: "format", note: () => "the format: %s a word, %d a number, \\n a new line" } },
  run(ctx, _flags, words) {
    const sh = ctx.shell;
    let into: string | null = null;
    let i = 0;
    if (words[0] === "-v") {
      into = words[1] ?? "";
      i = 2;
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(into)) return fail(ctx, `printf: \`${into}': not a valid identifier`, 2);
    }
    if (words[i] === "--") i++;
    const format = words[i];
    if (format === undefined) return fail(ctx, `printf: usage: ${printfCmd.usage}`, 2);
    const { text, status } = printf(ctx, format, words.slice(i + 1));
    if (into !== null) sh.setVar(into, text);
    else ctx.out(text);
    return status;
  },
};

// ---- env and printenv ---------------------------------------------------------------------------------------------

const printenv: Command = {
  name: "printenv",
  summary: "prints the environment, or the values of the variables named",
  spec: { flags: { "0": "end each value with a zero byte, not a new line" }, long: { null: "0" }, operand: { label: "variable", note: () => "a variable to print" } },
  run(ctx, flags, operands) {
    const env = ctx.shell.exportedEnv("/usr/bin/printenv");
    const end = flags.has("0") ? "\0" : "\n";
    if (!operands.length) {
      ctx.out([...env].map(([k, v]) => `${k}=${v}${end}`).join(""));
      return 0;
    }
    let status = 0;
    for (const n of operands) {
      const v = env.get(n);
      if (v === undefined || n.includes("=")) status = 1;
      else ctx.out(`${v}${end}`);
    }
    return status;
  },
};

const env: Command = {
  name: "env",
  summary: "prints the environment, or runs a command with variables set: env NAME=value command",
  wraps: true,
  spec: {
    flags: { i: "start with an empty environment", "0": "end each line with a zero byte" },
    values: { u: "remove this variable" },
    long: { "ignore-environment": "i", unset: "u", null: "0" },
    permute: false,
    operand: { label: "command", note: (w) => (w.includes("=") ? "a variable to set for the command" : "the command to run") },
  },
  run(ctx, flags, operands, values) {
    const sh = ctx.shell;
    const sets: [string, string][] = [];
    let i = 0;
    for (; i < operands.length && /^[^=]+=/.test(operands[i]!); i++) {
      const eq = operands[i]!.indexOf("=");
      sets.push([operands[i]!.slice(0, eq), operands[i]!.slice(eq + 1)]);
    }
    const argv = operands.slice(i);
    const unsetName = values.get("u");
    if (!argv.length) {
      const list = flags.has("i") ? new Map<string, string>() : sh.exportedEnv("/usr/bin/env");
      if (unsetName) list.delete(unsetName);
      for (const [k, v] of sets) list.set(k, v);
      const end = flags.has("0") ? "\0" : "\n";
      ctx.out([...list].map(([k, v]) => `${k}=${v}${end}`).join(""));
      return 0;
    }
    return sh.withEnvironment(
      (e) => {
        if (flags.has("i")) e.clear();
        if (unsetName) e.delete(unsetName);
        for (const [k, v] of sets) e.set(k, v);
      },
      () => {
        const status = sh.runProgram(argv, ctx);
        if (status === null) {
          ctx.err(`env: ‘${argv[0]}’: No such file or directory\n`);
          return 127;
        }
        return status;
      },
    );
  },
};

export const VARS: Command[] = [exporter, unset, declarer("declare"), declarer("typeset"), declarer("readonly"), type, hash, alias, unalias, sourcer("source"), sourcer("."), printfCmd, printenv, env];
