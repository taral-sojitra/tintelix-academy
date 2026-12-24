import { describe, expect, it } from "vitest";
import { crontabErrors, matches, parseCronLine } from "./cron";
import { createShell } from "./shell";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const lines = (...xs: string[]) => xs.map((x) => `${x}\n`).join("");
const at = (iso: string) => Date.parse(`${iso}Z`) / 1000;
const job = (line: string) => {
  const p = parseCronLine(line, false);
  if (p.kind !== "job" || !p.schedule) throw new Error(line);
  return p.schedule;
};

describe("crontab lines", () => {
  it("match by minute, hour, day, month and weekday", () => {
    const office = job("*/15 9-17 * * 1-5 x");
    expect(matches(office, at("2026-11-02T09:45:00"))).toBe(true);
    expect(matches(office, at("2026-11-02T09:50:00"))).toBe(false);
    expect(matches(office, at("2026-11-01T09:45:00"))).toBe(false);
    expect(matches(job("0 2 * * * x"), at("2026-11-02T02:00:00"))).toBe(true);
    expect(matches(job("0 0 1 * mon x"), at("2026-11-02T00:00:00"))).toBe(true);
    expect(matches(job("0 0 1 * mon x"), at("2026-11-01T00:00:00"))).toBe(true);
    expect(matches(job("@daily x"), at("2026-11-02T00:00:00"))).toBe(true);
    expect(matches(job("0 0 * * 7 x"), at("2026-11-01T00:00:00"))).toBe(true);
    expect(matches(job("0 0 * jan,nov sun x"), at("2026-11-01T00:00:00"))).toBe(true);
  });

  it("name their mistakes with crontab's line numbers", () => {
    expect(crontabErrors("61 * * * * x\n", "-")).toEqual(['"-":0: bad minute']);
    expect(crontabErrors("x\n", "-")).toEqual(['"-":1: bad minute']);
    expect(crontabErrors("* 25 * * * x\n", "-")).toEqual(['"-":0: bad hour']);
    expect(crontabErrors("* * * * 8 x\n", "-")).toEqual(['"-":0: bad day-of-week']);
    expect(crontabErrors("* * * * * x\n\n* 61 * * * y\n", "/tmp/ct")).toEqual(['"/tmp/ct":2: bad hour']);
    expect(crontabErrors("@bogus x\n", "-")).toEqual(['"-":0: bad time specifier']);
    expect(crontabErrors("SHELL=/bin/sh\n# note\n@reboot x\n*/0 * * * * y\n", "-")).toEqual(['"-":3: bad minute']);
  });
});

describe("crontab", () => {
  it("installs, lists and removes your crontab", () => {
    const sh = createShell();
    expect(outcome(sh.run("crontab -l"))).toEqual(["", "no crontab for dev\n", 1]);
    expect(outcome(sh.run("echo '*/15 * * * * date >> ~/ticks.log' | crontab -"))).toEqual(["", "", 0]);
    expect(sh.run("crontab -l").stdout).toBe("*/15 * * * * date >> ~/ticks.log\n");
    expect(sh.run("sudo ls -l /var/spool/cron/crontabs").stdout).toBe("total 4\n-rw------- 1 dev crontab 33 Nov  1 10:00 dev\n");
    expect(outcome(sh.run("crontab -r"))).toEqual(["", "", 0]);
    expect(outcome(sh.run("crontab -r"))).toEqual(["", "no crontab for dev\n", 1]);
  });

  it("refuses a bad line, a missing file, and -u for anyone but root", () => {
    const sh = createShell();
    expect(outcome(sh.run("echo '61 * * * * x' | crontab -"))).toEqual(["", "\"-\":0: bad minute\nerrors in crontab file, can't install.\n", 1]);
    expect(outcome(sh.run("crontab nope"))).toEqual(["", "nope: No such file or directory\n", 1]);
    expect(outcome(sh.run("crontab -u www-data -l"))).toEqual(["", "must be privileged to use -u\n", 1]);
    expect(outcome(sh.run("sudo crontab -u nobody -l"))).toEqual(["", "no crontab for nobody\n", 1]);
    expect(sh.run("sudo crontab -u ghost -l").stderr).toBe("crontab:  user `ghost' unknown\n");
    expect(sh.run("crontab -e").exit).toBe(1);
    expect(sh.run("which crontab").stdout).toBe("/usr/bin/crontab\n");
  });
});

describe("cron", () => {
  it("fires the hourly line and the nightly backup as the clock passes them, in order (Review Focus 4)", () => {
    const sh = createShell();
    sh.run("sleep 16h");
    const cmds = sh.run("journalctl -u cron | grep CMD").stdout.split("\n").filter(Boolean);
    expect(cmds.length).toBe(3 + 16 + 1);
    expect(cmds[3]).toBe("Nov 01 10:17:00 shop-server CRON[2042]: (root) CMD (cd / && run-parts --report /etc/cron.hourly)");
    expect(cmds.at(-2)).toBe("Nov 02 01:17:00 shop-server CRON[2072]: (root) CMD (cd / && run-parts --report /etc/cron.hourly)");
    expect(sh.run("journalctl -u cron -n 4").stdout).toBe(
      lines(
        "Nov 02 02:00:00 shop-server CRON[2073]: pam_unix(cron:session): session opened for user root(uid=0) by (uid=0)",
        "Nov 02 02:00:00 shop-server CRON[2074]: (root) CMD (/home/dev/shop/scripts/backup.sh)",
        "Nov 02 02:00:00 shop-server CRON[2073]: (CRON) info (No MTA installed, discarding output)",
        "Nov 02 02:00:00 shop-server CRON[2073]: pam_unix(cron:session): session closed for user root",
      ),
    );
    expect(sh.run("ls /var/backups").stdout).toBe("");
  });

  it("runs the backup once the script may run, as root, writing that night's file (Review Focus 4)", () => {
    const sh = createShell();
    sh.run("chmod +x ~/shop/scripts/backup.sh && sleep 16h");
    expect(sh.run("ls -l /var/backups").stdout).toMatch(/^total \d+\n-rw-r--r-- 1 root root +\d+ Nov {2}2 02:00 shop-2026-11-02\.sql\.gz\n$/);
    expect(sh.run("journalctl -u cron -n 3").stdout).not.toMatch(/No MTA/);
  });

  it("runs your own jobs with cron's PATH in your home, and drops their output", () => {
    const sh = createShell();
    sh.run("echo '*/15 * * * * date >> ~/ticks.log' | crontab -");
    sh.run("sleep 1h");
    expect(sh.run("cat ~/ticks.log").stdout).toBe(lines("Sun Nov  1 10:15:00 UTC 2026", "Sun Nov  1 10:30:00 UTC 2026", "Sun Nov  1 10:45:00 UTC 2026", "Sun Nov  1 11:00:00 UTC 2026"));
    expect(sh.run("ls -l ~/ticks.log").stdout).toMatch(/^-rw-r--r-- 1 dev dev 116 Nov {2}1 11:00 /);
    const loud = createShell();
    loud.run("echo '* * * * * echo hi; pwd' | crontab -");
    loud.run("sleep 1m");
    expect(loud.run("journalctl -u cron -n 3").stdout).toMatch(/\(dev\) CMD \(echo hi; pwd\)\n.*No MTA installed/);
  });

  it("runs a job that sleeps in the background, without crashing or holding up the clock (final review)", () => {
    const sh = createShell();
    sh.run("echo '* * * * * sleep 120; date >> ~/woke.log' | crontab -");
    const r = sh.run("sleep 5m");
    expect(r.exit).toBe(0);
    expect(sh.run("date").stdout).toBe("Sun Nov  1 10:05:00 UTC 2026\n");
    expect(sh.run("wc -l < ~/woke.log").stdout).toBe("5\n");
  });

  it("stops firing when the cron service is stopped", () => {
    const sh = createShell();
    sh.run("sudo systemctl stop cron && sleep 1h");
    expect(sh.run("journalctl -u cron | grep -c CMD").stdout).toBe("3\n");
  });
});

describe("cron's environment after the final review", () => {
  it("gives a job only cron's variables, not the ones you exported", () => {
    const sh = createShell();
    sh.run("export FOO=1");
    sh.run(`echo '* * * * * echo "[$FOO][$SSH_TTY][$HOME][$PATH]" >> ~/env.log' | crontab -`);
    sh.run("sleep 1m");
    expect(sh.run("head -n 1 ~/env.log").stdout).toBe("[][][/home/dev][/usr/bin:/bin]\n");
    expect(sh.run("echo $FOO").stdout).toBe("1\n");
  });
});
