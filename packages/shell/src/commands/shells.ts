import { runScript, runText } from "../script";
import type { Command } from "./types";

/** bash and sh (dash) as programs: `-c 'line'` runs one line, a file runs as a script; alone, they'd start another shell. */
function shell(name: "bash" | "sh" | "dash", dash: boolean): Command {
  return {
    name,
    summary: dash ? "the POSIX shell (dash): runs a script, or a line with -c" : "runs a bash script, or a line with -c",
    spec: {
      flags: { x: "show each command before it runs (set -x)", e: "stop at the first command that fails (set -e)", u: "stop at a variable that isn't set (set -u)" },
      values: { c: "the command line to run" },
      permute: false,
      operand: { label: "script", note: () => "the script file to run" },
    },
    run(ctx, flags, operands, values) {
      const sh = ctx.shell;
      const line = values.get("c");
      const options = { xtrace: flags.has("x"), errexit: flags.has("e"), nounset: flags.has("u") };
      // An error names the shell as it was started: sh, /bin/sh, bash.
      const as = ctx.pipeline?.find((m) => m.pid === ctx.pid)?.argv[0] ?? name;
      if (line !== undefined) return runText(sh, line, as, operands.slice(1), ctx, dash ? "dash" : "c", options);
      const [file, ...args] = operands;
      if (file === undefined) {
        ctx.note(`${name} alone would start another shell inside this one; the practice shell stays in the one you have. Give it a script, or a line with -c.`);
        return 0;
      }
      const found = sh.fs.lookup(sh.resolve(file), sh.who());
      if (!found.ok) {
        ctx.err(dash ? `${as}: 0: cannot open ${file}: No such file\n` : `${as}: ${file}: No such file or directory\n`);
        return dash ? 2 : 127;
      }
      return runScript(sh, file, found.real, args, ctx, dash, options);
    },
  };
}

export const SHELLS: Command[] = [shell("bash", false), shell("sh", true), shell("dash", true)];
