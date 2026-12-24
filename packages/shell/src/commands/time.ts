import { missing } from "./basic";
import type { Command } from "./types";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const pad = (n: number, w = 2, c = "0") => String(n).padStart(w, c);

/** The n-th given weekday (0 Sunday) of a month at an hour UTC; n = -1 for the last one. */
function nthDay(year: number, month: number, weekday: number, n: number, hourUtc: number): number {
  if (n > 0) {
    const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
    const day = 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
    return Date.UTC(year, month, day, hourUtc) / 1000;
  }
  const last = new Date(Date.UTC(year, month + 1, 0));
  const day = last.getUTCDate() - ((last.getUTCDay() - weekday + 7) % 7);
  return Date.UTC(year, month, day, hourUtc) / 1000;
}

/**
 * The offset and abbreviation TZ names at a time: UTC, Asia/Kolkata, Asia/Tokyo, Europe/London and Berlin (EU summer
 * time), America/New_York, Chicago, Denver and Los_Angeles (US daylight time). A name glibc can't find counts as UTC
 * under the letters it starts with, as glibc does (Mars/Phobos shows Mars).
 */
export function zone(tz: string | undefined, t: number): { offset: number; abbr: string } {
  if (!tz || /^(:?(Etc\/)?(UTC|UCT|Universal|Zulu))$/.test(tz)) return { offset: 0, abbr: "UTC" };
  const year = new Date(t * 1000).getUTCFullYear();
  const eu = t >= nthDay(year, 2, 0, -1, 1) && t < nthDay(year, 9, 0, -1, 1);
  const us = (std: number) => t >= nthDay(year, 2, 0, 2, 2 - std) && t < nthDay(year, 10, 0, 1, 1 - std);
  switch (tz.replace(/^:/, "")) {
    case "GMT":
    case "Etc/GMT":
      return { offset: 0, abbr: "GMT" };
    case "Asia/Kolkata":
    case "Asia/Calcutta":
      return { offset: 19800, abbr: "IST" };
    case "Asia/Tokyo":
      return { offset: 32400, abbr: "JST" };
    case "Asia/Singapore":
      return { offset: 28800, abbr: "+08" };
    case "Europe/London":
      return eu ? { offset: 3600, abbr: "BST" } : { offset: 0, abbr: "GMT" };
    case "Europe/Berlin":
    case "Europe/Paris":
    case "Europe/Amsterdam":
      return eu ? { offset: 7200, abbr: "CEST" } : { offset: 3600, abbr: "CET" };
    case "America/New_York":
      return us(-5) ? { offset: -14400, abbr: "EDT" } : { offset: -18000, abbr: "EST" };
    case "America/Chicago":
      return us(-6) ? { offset: -18000, abbr: "CDT" } : { offset: -21600, abbr: "CST" };
    case "America/Denver":
      return us(-7) ? { offset: -21600, abbr: "MDT" } : { offset: -25200, abbr: "MST" };
    case "America/Los_Angeles":
      return us(-8) ? { offset: -25200, abbr: "PDT" } : { offset: -28800, abbr: "PST" };
  }
  const letters = /^[A-Za-z]+/.exec(tz.replace(/^:/, ""));
  return { offset: 0, abbr: letters && letters[0].length >= 3 ? letters[0] : "UTC" };
}

/** A zone real servers have in tzdata (a region tzdata uses, then a city) that zone() above doesn't know. */
export function missingZone(tz: string | undefined): boolean {
  if (!tz) return false;
  const name = tz.replace(/^:/, "");
  return /^(Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Europe|Indian|Pacific)\/[A-Za-z_+-]+(\/[A-Za-z_+-]+)?$/.test(name) && zone(name, 0).abbr === name.split("/")[0];
}

/** A time (epoch seconds, UTC) in GNU date's FORMAT: the C locale's names, and an unknown %X printed as typed. */
export function strftime(format: string, t: number, z: { offset: number; abbr: string } = { offset: 0, abbr: "UTC" }): string {
  const d = new Date((Math.floor(t) + z.offset) * 1000);
  const [Y, m, dd, H, M, S, w] = [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCDay()];
  const yday = Math.floor((Date.UTC(Y, m, dd) - Date.UTC(Y, 0, 1)) / 86400000) + 1;
  const codes: Record<string, () => string> = {
    Y: () => String(Y),
    C: () => pad(Math.floor(Y / 100)),
    y: () => pad(Y % 100),
    m: () => pad(m + 1),
    d: () => pad(dd),
    e: () => pad(dd, 2, " "),
    H: () => pad(H),
    k: () => pad(H, 2, " "),
    I: () => pad(H % 12 || 12),
    l: () => pad(H % 12 || 12, 2, " "),
    M: () => pad(M),
    S: () => pad(S),
    p: () => (H < 12 ? "AM" : "PM"),
    a: () => DAYS[w]!.slice(0, 3),
    A: () => DAYS[w]!,
    b: () => MONTHS[m]!.slice(0, 3),
    h: () => MONTHS[m]!.slice(0, 3),
    B: () => MONTHS[m]!,
    j: () => pad(yday, 3),
    u: () => String(w || 7),
    w: () => String(w),
    s: () => String(Math.floor(t)),
    Z: () => z.abbr,
    z: () => `${z.offset < 0 ? "-" : "+"}${pad(Math.floor(Math.abs(z.offset) / 3600))}${pad(Math.floor((Math.abs(z.offset) % 3600) / 60))}`,
    F: () => `${Y}-${pad(m + 1)}-${pad(dd)}`,
    T: () => `${pad(H)}:${pad(M)}:${pad(S)}`,
    R: () => `${pad(H)}:${pad(M)}`,
    D: () => `${pad(m + 1)}/${pad(dd)}/${pad(Y % 100)}`,
    c: () => `${DAYS[w]!.slice(0, 3)} ${MONTHS[m]!.slice(0, 3)} ${pad(dd, 2, " ")} ${pad(H)}:${pad(M)}:${pad(S)} ${Y}`,
    n: () => "\n",
    t: () => "\t",
    "%": () => "%",
  };
  return format.replace(/%(.)/g, (all, c: string) => codes[c]?.() ?? all);
}

/** The default `date` line: Sun Nov  1 10:00:00 UTC 2026. */
export const DATE_FORMAT = "%a %b %e %H:%M:%S %Z %Y";

const date: Command = {
  name: "date",
  summary: "prints the date and time, in a format you choose with +",
  spec: {
    flags: { u: "in UTC", R: "in the email format, RFC 5322", I: "as an ISO 8601 date: 2026-11-01" },
    values: { d: "show this time instead of now: @ and seconds since 1970" },
    long: { utc: "u", "rfc-email": "R", "iso-8601": "I", date: "d" },
    operand: { label: "format", note: (w) => (w.startsWith("+") ? "the format: %F date, %T time, %H hour…" : "a date to set the clock to") },
  },
  run(ctx, flags, operands, values) {
    let t = ctx.shell.now;
    const d = values.get("d");
    if (d !== undefined) {
      const m = /^@(-?\d+)$/.exec(d.trim());
      if (!m && d.trim() !== "now") {
        ctx.err(`date: invalid date ‘${d}’\n`);
        return 1;
      }
      if (m) t = Number(m[1]);
    }
    const [first, ...rest] = operands;
    if (first !== undefined && !first.startsWith("+")) {
      ctx.err(`date: invalid date ‘${first}’\n`);
      return 1;
    }
    if (rest.length) return missing(ctx, "date", `extra operand ‘${rest[0]}’`);
    const format = first !== undefined ? first.slice(1) : flags.has("R") ? "%a, %d %b %Y %H:%M:%S %z" : flags.has("I") ? "%F" : DATE_FORMAT;
    // TZ reaches date when it's exported, or set in front of the command (TZ=Asia/Kolkata date).
    const tz = flags.has("u") ? undefined : ctx.shell.exportedEnv().get("TZ");
    ctx.out(`${strftime(format, t, zone(tz, t))}\n`);
    if (missingZone(tz))
      ctx.note(
        `This practice terminal knows only a few time zones (UTC, Asia/Kolkata, Asia/Tokyo, Asia/Singapore, Europe/London, Europe/Berlin, Europe/Paris, Europe/Amsterdam and four in America), so it printed UTC's time. A real server has every zone, and prints ${tz!.replace(/^:/, "")}'s time.`,
      );
    return 0;
  },
};

const UNIT: Record<string, number> = { "": 1, s: 1, m: 60, h: 3600, d: 86400 };

/** A length of time in words, for the note: 16 hours, 1 minute 30 seconds. */
function inWords(seconds: number): string {
  const parts: string[] = [];
  let left = Math.round(seconds);
  for (const [n, word] of [
    [86400, "day"],
    [3600, "hour"],
    [60, "minute"],
    [1, "second"],
  ] as const) {
    const k = Math.floor(left / n);
    if (k) parts.push(`${k} ${word}${k === 1 ? "" : "s"}`);
    left -= k * n;
  }
  return parts.join(" ") || "under a second";
}

/** The clock steps a minute at a time for cron, so one sleep moves it at most 31 days (about half a second's work). */
const MAX_SLEEP = 31 * 86400;

const sleep: Command = {
  name: "sleep",
  summary: "waits: 30 seconds, 5m, 2h or 1d",
  spec: { operand: { label: "time", note: () => "how long: a number of seconds, or with m, h or d" } },
  run(ctx, _flags, operands) {
    if (!operands.length) return missing(ctx, "sleep");
    let total = 0;
    for (const w of operands) {
      const m = /^(\d+(?:\.\d*)?|\.\d+)([smhd]?)$/.exec(w);
      if (!m) return missing(ctx, "sleep", `invalid time interval ‘${w}’`);
      total += Number(m[1]) * UNIT[m[2]!]!;
    }
    if (total > MAX_SLEEP) {
      ctx.note(`The practice clock moves at most 31 days for one sleep, so it jumped 31 days; a real terminal would wait ${inWords(total)} (Ctrl+C stops it).`);
      total = MAX_SLEEP;
    } else if (total >= 60) ctx.note(`The practice clock jumped ${inWords(total)} at once; a real terminal would wait that long before the next prompt (Ctrl+C stops it).`);
    ctx.shell.advance(total);
    return 0;
  },
};

export const TIME: Command[] = [date, sleep];
