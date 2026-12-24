/** Output formats copied from GNU coreutils 9.4, so the practice shell prints what a real one would. */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Half of an average Gregorian year: GNU ls shows the time, not the year, for anything newer. */
const SIX_MONTHS = 31556952 / 2;

const pad2 = (n: number, fill = "0") => String(n).padStart(2, fill);

/** The date column of ls -l, in UTC: "Oct 28 14:05" for the last six months, "Apr 12  2026" for older or future times. */
export function lsDate(mtime: number, now: number): string {
  const d = new Date(mtime * 1000);
  const head = `${MONTHS[d.getUTCMonth()]} ${pad2(d.getUTCDate(), " ")}`;
  const recent = mtime > now - SIX_MONTHS && mtime <= now;
  return recent ? `${head} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}` : `${head}  ${d.getUTCFullYear()}`;
}

const UNITS = ["K", "M", "G", "T"];

/** A size as ls -h writes it: bytes below 1024; then one decimal rounded up below 10 units, whole units rounded up above. */
export function humanSize(bytes: number): string {
  if (bytes < 1024) return String(bytes);
  let unit = 0;
  let div = 1024;
  while (bytes >= div * 1024 && unit < UNITS.length - 1) {
    div *= 1024;
    unit++;
  }
  const tenths = Math.ceil((bytes * 10) / div);
  if (tenths < 100) return `${(tenths / 10).toFixed(1)}${UNITS[unit]}`;
  const whole = Math.ceil(bytes / div);
  if (whole >= 1024 && unit < UNITS.length - 1) return `1.0${UNITS[unit + 1]}`;
  return `${whole}${UNITS[unit]}`;
}

/** Characters a shell would treat specially anywhere in a word; # and ~ only start one. Checked against GNU ls 9.4. */
const SPECIAL = /[\s!"$&'()*;<=>?[\\^`|]/;
const control = (name: string) => [...name].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127);

/** Whether ls would quote this name in a terminal. */
export const needsQuote = (name: string) => SPECIAL.test(name) || /^[#~]/.test(name) || control(name);

/** A name as GNU ls's shell-escape style shows it: as is; in single quotes; in double quotes if it holds a ' and nothing double quotes would change; else '…'\''…'. */
export function quoteName(name: string): string {
  if (!needsQuote(name)) return name;
  if (!name.includes("'")) return `'${name}'`;
  if (!/[$`\\"!]/.test(name)) return `"${name}"`;
  return `'${name.replace(/'/g, "'\\''")}'`;
}

/** A name as GNU tools quote it in their messages: always quoted, '…' unless the name needs another style. */
export const quoteArg = (name: string) => (needsQuote(name) ? quoteName(name) : `'${name}'`);

/**
 * Names in columns, as GNU ls lays them out for a terminal: filled top to bottom, two spaces between columns, and the
 * most columns whose lines stay shorter than the width (GNU's calculate_columns).
 */
export function columns(names: string[], width = 80): string {
  const n = names.length;
  if (!n) return "";
  let best = { cols: 1, rows: n, widths: [Math.max(...names.map((s) => s.length))] };
  for (let cols = 2; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    // With fewer names than columns × rows, some layouts leave a column empty: GNU skips those.
    if (Math.ceil(n / rows) !== cols) continue;
    const widths = Array.from({ length: cols }, (_, c) => Math.max(...names.slice(c * rows, (c + 1) * rows).map((s) => s.length)));
    const line = widths.reduce((sum, w, c) => sum + w + (c < cols - 1 ? 2 : 0), 0);
    if (line < width) best = { cols, rows, widths };
  }
  const out: string[] = [];
  for (let r = 0; r < best.rows; r++) {
    let line = "";
    for (let c = 0; c < best.cols; c++) {
      const name = names[c * best.rows + r];
      if (name === undefined) continue;
      line += c < best.cols - 1 && names[(c + 1) * best.rows + r] !== undefined ? name.padEnd(best.widths[c]! + 2) : name;
    }
    out.push(line.trimEnd());
  }
  return `${out.join("\n")}\n`;
}
