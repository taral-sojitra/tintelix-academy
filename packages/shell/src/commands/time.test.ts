import { describe, expect, it } from "vitest";
import { createShell } from "../shell";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];

describe("date", () => {
  it("prints the machine's clock in GNU's formats", () => {
    const sh = createShell();
    expect(sh.run("date").stdout).toBe("Sun Nov  1 10:00:00 UTC 2026\n");
    expect(sh.run("date +%F").stdout).toBe("2026-11-01\n");
    expect(sh.run("date '+%Y-%m-%d %H:%M:%S %a %b %e %j %s %Z %z %u %A %B %D %R %T %y %I %p %%'").stdout).toBe("2026-11-01 10:00:00 Sun Nov  1 305 1793527200 UTC +0000 7 Sunday November 11/01/26 10:00 10:00:00 26 10 AM %\n");
    expect(sh.run("date -u").stdout).toBe("Sun Nov  1 10:00:00 UTC 2026\n");
    expect(sh.run("date -R").stdout).toBe("Sun, 01 Nov 2026 10:00:00 +0000\n");
    expect(sh.run("date -I").stdout).toBe("2026-11-01\n");
    expect(sh.run("date -d @1793873400").stdout).toBe("Thu Nov  5 10:10:00 UTC 2026\n");
    expect(sh.run("date +%Q").stdout).toBe("%Q\n");
    expect(outcome(sh.run("date nope"))).toEqual(["", "date: invalid date ‘nope’\n", 1]);
  });
});

describe("sleep", () => {
  it("moves the practice clock forward at once, and says so", () => {
    const sh = createShell();
    const r = sh.run("sleep 16h");
    expect(outcome(r)).toEqual(["", "", 0]);
    expect(r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("")).toMatch(/16 hours/);
    expect(sh.run("date").stdout).toBe("Mon Nov  2 02:00:00 UTC 2026\n");
    sh.run("sleep 1m 30 0.5");
    expect(sh.run("date +%T").stdout).toBe("02:01:30\n");
    expect(sh.now).toBe(1793527200 + 16 * 3600 + 90.5);
  });

  it("names its failures as GNU does", () => {
    const sh = createShell();
    expect(outcome(sh.run("sleep"))).toEqual(["", "sleep: missing operand\nTry 'sleep --help' for more information.\n", 1]);
    expect(outcome(sh.run("sleep x"))).toEqual(["", "sleep: invalid time interval ‘x’\nTry 'sleep --help' for more information.\n", 1]);
    expect(sh.run("sleep 1x").stderr).toBe("sleep: invalid time interval ‘1x’\nTry 'sleep --help' for more information.\n");
    expect(sh.now).toBe(1793527200);
  });

  it("lives in /usr/bin with date", () => {
    expect(createShell().run("which date sleep").stdout).toBe("/usr/bin/date\n/usr/bin/sleep\n");
  });
});

describe("the clock's events", () => {
  it("fires what falls due as sleep passes it, in time order", () => {
    const sh = createShell();
    const fired: string[] = [];
    sh.schedule(sh.now + 120, () => fired.push(`b ${sh.now}`));
    sh.schedule(sh.now + 60, () => fired.push(`a ${sh.now}`));
    sh.run("sleep 90");
    expect(fired).toEqual([`a ${1793527200 + 60}`]);
    sh.run("sleep 60");
    expect(fired).toEqual([`a ${1793527200 + 60}`, `b ${1793527200 + 120}`]);
  });

  it("runs an event due within a few seconds before the next command, which starts a second later", () => {
    const sh = createShell();
    let at = 0;
    sh.schedule(sh.now + 2, () => (at = sh.now));
    expect(sh.run("date +%T").stdout).toBe("10:00:03\n");
    expect(at).toBe(1793527202);
    expect(createShell().run("date +%T").stdout).toBe("10:00:00\n");
  });

  it("moves the clock at most 31 days for one sleep, so a huge one can't freeze the page (final review)", () => {
    const sh = createShell();
    const started = Date.now();
    const r = sh.run("sleep 40d");
    expect(Date.now() - started).toBeLessThan(3000);
    expect(r.exit).toBe(0);
    expect(r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("")).toContain("31 days");
    expect(sh.run("date").stdout).toBe("Wed Dec  2 10:00:00 UTC 2026\n");
  });

  it("calls the minute hook for every minute the clock passes", () => {
    const sh = createShell();
    const minutes: number[] = [];
    sh.onMinute((t) => minutes.push((t - 1793527200) / 60));
    sh.advance(150);
    expect(minutes).toEqual([1, 2]);
  });
});

describe("time zones after the final review", () => {
  it("says when it doesn't know a real zone, and stays quiet about a name that isn't one", () => {
    const sh = createShell();
    const r = sh.run("TZ=Australia/Sydney date");
    expect(r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("")).toBe(
      "This practice terminal knows only a few time zones (UTC, Asia/Kolkata, Asia/Tokyo, Asia/Singapore, Europe/London, Europe/Berlin, Europe/Paris, Europe/Amsterdam and four in America), so it printed UTC's time. A real server has every zone, and prints Australia/Sydney's time.\n",
    );
    expect(sh.run("TZ=Mars/Phobos date").chunks.some((c) => c.stream === "note")).toBe(false);
    expect(sh.run("TZ=Asia/Kolkata date").chunks.some((c) => c.stream === "note")).toBe(false);
  });
});
