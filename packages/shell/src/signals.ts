/** Linux's signals as bash names them, with what each does to a process that doesn't handle it. */

const NAMES = ["", "HUP", "INT", "QUIT", "ILL", "TRAP", "ABRT", "BUS", "FPE", "KILL", "USR1", "SEGV", "USR2", "PIPE", "ALRM", "TERM", "STKFLT", "CHLD", "CONT", "STOP", "TSTP", "TTIN", "TTOU", "URG", "XCPU", "XFSZ", "VTALRM", "PROF", "WINCH", "IO", "PWR", "SYS"];

/** A signal's name without SIG: TERM, RTMIN+3, RTMAX-1; undefined for 32 and 33, which glibc keeps. */
export function signalName(n: number): string | undefined {
  if (n >= 1 && n <= 31) return NAMES[n];
  if (n >= 34 && n <= 64) return n <= 49 ? (n === 34 ? "RTMIN" : `RTMIN+${n - 34}`) : n === 64 ? "RTMAX" : `RTMAX-${64 - n}`;
  return undefined;
}

/** A signal given by number or name (SIG optional, any case); null when it isn't one. */
export function parseSignal(spec: string): number | null {
  if (/^\d+$/.test(spec)) {
    const n = Number(spec);
    return n === 0 || signalName(n) ? n : null;
  }
  const name = spec.toUpperCase().replace(/^SIG/, "");
  for (let n = 1; n <= 64; n++) if (signalName(n) === name) return n;
  return null;
}

/** What a signal does by default: end the process, stop it, continue it, or nothing. */
export function defaultAction(n: number): "end" | "stop" | "cont" | "ignore" {
  const name = signalName(n) ?? "";
  if (["CHLD", "URG", "WINCH"].includes(name)) return "ignore";
  if (["STOP", "TSTP", "TTIN", "TTOU"].includes(name)) return "stop";
  if (name === "CONT") return "cont";
  return "end";
}

/** bash's kill -l: five to a row, each `NN) SIGNAME` and a tab. */
export function signalTable(): string {
  const cells: string[] = [];
  for (let n = 1; n <= 64; n++) {
    const name = signalName(n);
    if (name) cells.push(`${String(n).padStart(2)}) SIG${name}`);
  }
  const rows: string[] = [];
  for (let i = 0; i < cells.length; i += 5) rows.push(cells.slice(i, i + 5).join("\t") + (i + 5 >= cells.length ? "\t" : ""));
  return rows.map((r) => `${r}\n`).join("");
}

export const SIGKILL = 9;
export const SIGTERM = 15;
export const SIGHUP = 1;
