import type { Part } from "../args";
import { parseSignal, signalName, signalTable } from "../signals";
import { matching } from "./ps";
import type { Command, CommandContext } from "./types";

const USAGE = "kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]\n";
const PROCPS_USAGE = `
Usage:
 kill [options] <pid> [...]

Options:
 <pid> [...]            send signal to every <pid> listed
 -<signal>, -s, --signal <signal>
                        specify the <signal> to be sent
 -q, --queue <value>    integer value to be sent with the signal
 -l, --list=[<signal>]  list all signal names, or convert one to a name
 -L, --table            list all signal names in a nice table

 -h, --help     display this help and exit
 -V, --version  output version information and exit

For more details see kill(1).
`;

/** Explains a refusal: who owns the process, and who may signal it. */
function refused(ctx: CommandContext, pid: number) {
  const p = ctx.shell.procs.get(pid);
  if (p) ctx.note(`${pid} is ${p.comm}, run by ${p.user}: you may signal only your own processes, and root any (sudo kill).`);
}

const killLabels = (words: string[]): Part[] =>
  words.map((w, i): Part => {
    if (words[i - 1] === "-s" || words[i - 1] === "-n") return { text: w, role: "operand", label: "signal", note: `the signal to send: ${signalName(parseSignal(w) ?? -1) ?? "unknown"}` };
    if (w === "-l" || w === "-L") return { text: w, role: "option", label: "option", note: "list the signals, or turn a name into a number" };
    if (w === "-s" || w === "-n") return { text: w, role: "option", label: "option", note: "the signal comes next" };
    if (/^-/.test(w)) {
      const n = parseSignal(w.slice(1));
      return { text: w, role: "option", label: "signal", note: n === null ? "not a signal" : n === 0 ? "signal 0: only check the process exists and is yours" : `signal ${n}, SIG${signalName(n)}` };
    }
    if (/^%/.test(w)) return { text: w, role: "operand", label: "job", note: "a job of this shell, by number" };
    return { text: w, role: "operand", label: "process", note: /^\d+$/.test(w) ? "a PID: ps or pgrep shows them" : "" };
  });

/** kill, as bash's builtin (`builtin`) or procps' /usr/bin/kill: the same signals, each with its own wording. */
function killer(builtin: boolean): Command {
  const name = "kill";
  return {
    name,
    summary: "sends a signal to processes: TERM unless you name another",
    builtin,
    spec: { raw: true, labels: killLabels },
    run(ctx, _flags, words) {
      const sh = ctx.shell;
      const bad = (what: string, why: string) => ctx.err(builtin ? `${ctx.shell.errName()}: kill: ${what}: ${why}\n` : `kill: ${why === "invalid signal specification" ? `unknown signal name ${what}` : `${what}: ${why}`}\n`);
      const usage = () => {
        if (builtin) ctx.err(USAGE);
        else ctx.out(PROCPS_USAGE);
        return builtin ? 2 : 1;
      };
      let sig = 15;
      let i = 0;
      if (words[0] === "-l" || words[0] === "-L") {
        const rest = words.slice(1);
        if (!rest.length) {
          ctx.out(signalTable());
          return 0;
        }
        let status = 0;
        for (const w of rest) {
          const n = /^\d+$/.test(w) ? (signalName(Number(w) > 128 ? Number(w) - 128 : Number(w)) ? Number(w) : null) : parseSignal(w);
          if (n === null) {
            bad(w, "invalid signal specification");
            status = 1;
          } else ctx.out(/^\d+$/.test(w) ? `${signalName(n > 128 ? n - 128 : n)}\n` : `${n}\n`);
        }
        return status;
      }
      if (words[0] === "-s" || words[0] === "-n") {
        const spec = words[1];
        if (spec === undefined) return usage();
        const n = parseSignal(spec);
        if (n === null) {
          bad(spec, "invalid signal specification");
          return 1;
        }
        sig = n;
        i = 2;
      } else if (words[0]?.startsWith("-") && words[0] !== "--" && words[0].length > 1) {
        const n = parseSignal(words[0].slice(1));
        if (n === null) {
          if (!builtin) {
            ctx.err(`kill: invalid argument ${words[0].slice(1, 2)}\n`);
            ctx.out(PROCPS_USAGE);
            return 1;
          }
          bad(words[0].slice(1), "invalid signal specification");
          return 1;
        }
        sig = n;
        i = 1;
      }
      if (words[i] === "--") i++;
      const targets = words.slice(i);
      if (!targets.length) return usage();
      let status = 0;
      const uid = sh.who().uid;
      for (const t of targets) {
        if (/^%/.test(t)) {
          bad(t, "no such job");
          status = 1;
          continue;
        }
        if (!/^-?\d+$/.test(t)) {
          bad(t, builtin ? "arguments must be process or job IDs" : "failed to parse argument");
          status = 1;
          continue;
        }
        const pid = Number(t);
        const result = sh.signal(pid, sig, uid);
        if (result === "ok") continue;
        status = 1;
        const why = result === "ESRCH" ? "No such process" : "Operation not permitted";
        ctx.err(builtin ? `${ctx.shell.errName()}: kill: (${pid}) - ${why}\n` : `kill: (${pid}): ${why}\n`);
        if (result === "EPERM") refused(ctx, pid);
      }
      if (sh.lastNote) {
        ctx.note(sh.lastNote);
        sh.lastNote = null;
      }
      return status;
    },
  };
}

const kill: Command = { ...killer(true), program: killer(false) };

const pkill: Command = {
  name: "pkill",
  summary: "sends a signal to processes picked by name: TERM unless you name another",
  spec: { raw: true, labels: (words) => words.map((w): Part => ({ text: w, role: w.startsWith("-") ? "option" : "operand", label: w.startsWith("-") ? "option" : "pattern", note: w.startsWith("-") ? "" : "an extended regular expression for the name, or the command line with -f" })) },
  run(ctx, _flags, words) {
    let sig = 15;
    const flags = new Set<string>();
    const values = new Map<string, string>();
    const operands: string[] = [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i]!;
      if (w === "--signal") {
        const n = parseSignal(words[++i] ?? "");
        if (n === null) {
          ctx.err(`pkill: Unknown signal "${words[i] ?? ""}".\n`);
          return 2;
        }
        sig = n;
      } else if (w === "-u") values.set("u", words[++i] ?? "");
      else if (/^-[efxc]+$/.test(w)) for (const c of w.slice(1)) flags.add(c);
      else if (/^-\w+$/.test(w) && parseSignal(w.slice(1)) !== null) sig = parseSignal(w.slice(1))!;
      else if (w.startsWith("-") && w.length > 1) {
        ctx.err(`pkill: invalid option -- '${w[1]}'\n\nUsage:\n pkill [options] <pattern>\n`);
        return 2;
      } else operands.push(w);
    }
    const found = matching(ctx, "pkill", flags, operands, values);
    if (typeof found === "number") return found;
    const uid = ctx.shell.who().uid;
    let sent = 0;
    for (const p of found) {
      const result = ctx.shell.signal(p.pid, sig, uid);
      if (result === "ok") {
        sent++;
        if (flags.has("e")) ctx.out(`${p.comm} killed (pid ${p.pid})\n`);
      } else if (result === "EPERM") ctx.err(`pkill: killing pid ${p.pid} failed: Operation not permitted\n`);
    }
    if (ctx.shell.lastNote) {
      ctx.note(ctx.shell.lastNote);
      ctx.shell.lastNote = null;
    }
    return sent ? 0 : 1;
  },
};

export const KILL: Command[] = [kill, pkill];
