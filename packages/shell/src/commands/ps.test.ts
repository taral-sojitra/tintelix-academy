import { describe, expect, it } from "vitest";
import { createShell } from "../shell";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const lines = (...xs: string[]) => xs.map((x) => `${x}\n`).join("");
const AUX = "USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND";
const EXPORT = "dev         1488 99.7  4.9 129408 99840 ?        R    09:40  19:55 python3 /opt/reports/export.py";

describe("ps", () => {
  it("shows the terminal's own processes by default: your shell and ps itself", () => {
    expect(createShell().run("ps").stdout).toBe(lines("    PID TTY          TIME CMD", "   1467 pts/0    00:00:00 bash", "   2041 pts/0    00:00:00 ps"));
  });

  it("shows everyone's with aux, cut to 80 columns at a terminal and whole in a pipe (Review Focus 1)", () => {
    const sh = createShell();
    const tty = sh.run("ps aux").stdout.split("\n");
    expect(tty[0]).toBe(AUX);
    expect(tty[1]).toBe("root           1  0.0  0.6  22436 13184 ?        Ss   06:12   0:02 /sbin/init");
    expect(tty).toContain("postgres     640  0.0  1.5 220880 30336 ?        Ss   06:12   0:00 /usr/lib/post");
    expect(tty).toContain(EXPORT.slice(0, 80));
    expect(tty).toContain("dev         2041  0.0  0.2   8592  4836 pts/0    R+   10:00   0:00 ps aux");
    expect(Math.max(...tty.map((l) => l.length))).toBe(80);
    const piped = sh.run("ps aux | cat").stdout.split("\n");
    expect(piped).toContain("postgres     640  0.0  1.5 220880 30336 ?        Ss   06:12   0:00 /usr/lib/postgresql/16/bin/postgres -D /var/lib/postgresql/16/main -c config_file=/etc/postgresql/16/main/postgresql.conf");
    expect(piped).toContain("dev         2042  0.0  0.0   5480  1920 pts/0    S+   10:00   0:00 cat");
  });

  it("lists the grep that searches its output, as the alias wrote it (Review Focus 1)", () => {
    expect(createShell().run("ps aux | grep python3").stdout).toBe(lines(EXPORT, "dev         2042  0.0  0.1   6544  2304 pts/0    S+   10:00   0:00 grep --color=auto python3"));
  });

  it("shows parents and start times with -ef, and chosen columns with -o", () => {
    const sh = createShell();
    const ef = sh.run("ps -ef").stdout.split("\n");
    expect(ef[0]).toBe("UID          PID    PPID  C STIME TTY          TIME CMD");
    expect(ef).toContain("root           1       0  0 06:12 ?        00:00:02 /sbin/init");
    expect(ef).toContain("dev         1467    1466  0 09:55 pts/0    00:00:00 -bash");
    expect(ef).toContain("dev         1488       1 99 09:40 ?        00:19:55 python3 /opt/reports/export.py".slice(0, 80));
    expect(ef).toContain("root           2       0  0 06:12 ?        00:00:00 [kthreadd]");
    expect(sh.run("ps -o pid,ppid,cmd -p 1467").stdout).toBe(lines("    PID    PPID CMD", "   1467    1466 -bash"));
    expect(sh.run("ps -o ppid= -p 1488").stdout).toBe("      1\n");
    expect(sh.run("ps -o pid,user,stat,%cpu,%mem,comm -p 812").stdout).toBe(lines("    PID USER     STAT %CPU %MEM COMMAND", "    812 www-data Ssl   0.9  3.0 node"));
  });

  it("picks by user, PID or name, and sorts", () => {
    const sh = createShell();
    expect(sh.run("ps -u dev").stdout).toBe(lines("    PID TTY          TIME CMD", "   1466 ?        00:00:00 sshd", "   1467 pts/0    00:00:00 bash", "   1488 ?        00:19:55 python3", "   2041 pts/0    00:00:00 ps"));
    expect(sh.run("ps -C nginx").stdout).toBe(lines("    PID TTY          TIME CMD", "    701 ?        00:00:00 nginx", "    702 ?        00:00:00 nginx", "    703 ?        00:00:00 nginx"));
    expect(sh.run("ps aux --sort=-%mem | head -n 4").stdout).toBe(
      lines(AUX, EXPORT, "www-data     812  0.9  3.0 998432 61440 ?        Ssl  06:12   2:13 /usr/bin/node /srv/shop-api/server.js", "postgres     640  0.0  1.5 220880 30336 ?        Ss   06:12   0:00 /usr/lib/postgresql/16/bin/postgres -D /var/lib/postgresql/16/main -c config_file=/etc/postgresql/16/main/postgresql.conf"),
    );
    expect(outcome(sh.run("ps -p 999"))).toEqual(["    PID TTY          TIME CMD\n", "", 1]);
  });

  it("counts CPU time as the clock moves", () => {
    const sh = createShell();
    sh.run("sleep 1h");
    expect(sh.run("ps -o time= -p 1488").stdout).toBe("01:19:44\n");
  });
});

describe("pgrep", () => {
  it("finds processes by name, or by the whole command line with -f", () => {
    const sh = createShell();
    expect(outcome(sh.run("pgrep server.js"))).toEqual(["", "", 1]);
    expect(sh.run("pgrep -f server.js").stdout).toBe("812\n");
    expect(sh.run("pgrep -a node").stdout).toBe("812 /usr/bin/node /srv/shop-api/server.js\n");
    expect(sh.run("pgrep -l python3").stdout).toBe("1488 python3\n");
    expect(sh.run("pgrep -c sshd").stdout).toBe("3\n");
    expect(sh.run("pgrep -u www-data -l .").stdout).toBe(lines("702 nginx", "703 nginx", "812 node"));
    expect(sh.run("pgrep -x ngin").exit).toBe(1);
    expect(outcome(sh.run("pgrep"))).toEqual(["", "pgrep: no matching criteria specified\nTry `pgrep --help' for more information.\n", 2]);
  });
});

describe("top", () => {
  it("prints one screen, the busiest process first", () => {
    const r = createShell().run("top");
    const out = r.stdout.split("\n");
    expect(out[0]).toBe("top - 10:00:00 up  3:48,  1 user,  load average: 1.00, 0.98, 0.82");
    expect(out[1]).toBe("Tasks:  22 total,   2 running,  20 sleeping,   0 stopped,   0 zombie");
    expect(out[2]).toBe("%Cpu(s): 50.0 us,  0.3 sy,  0.0 ni, 49.5 id,  0.0 wa,  0.0 hi,  0.2 si,  0.0 st ");
    expect(out[3]).toMatch(/^MiB Mem : {3}1967\.8 total, +\d+\.\d free, +\d+\.\d used, +\d+\.\d buff\/cache {5}$/);
    expect(out[4]).toMatch(/^MiB Swap: {6}0\.0 total, {6}0\.0 free, {6}0\.0 used\. +\d+\.\d avail Mem $/);
    expect(out[5]).toBe("");
    expect(out[6]).toBe("    PID USER      PR  NI    VIRT    RES    SHR S  %CPU  %MEM     TIME+ COMMAND");
    expect(out[7]).toBe("   1488 dev       20   0  129408  99840   6528 R  99.7   5.0  19:55.00 python3");
    expect(out[8]).toBe("    812 www-data  20   0  998432  61440  41984 S   0.3   3.0   2:13.55 node");
    expect(out.length - 1).toBe(24);
    expect(r.chunks.some((c) => c.stream === "note" && /until you press q/.test(c.text))).toBe(true);
  });

  it("prints every process in batch mode, and picks a user with -u", () => {
    const sh = createShell();
    expect(sh.run("top -b -n 1").stdout.split("\n").length - 1).toBe(7 + 22);
    expect(sh.run("top -b -n 1 -u www-data").stdout.split("\n").slice(7, -1)).toEqual([
      "    812 www-data  20   0  998432  61440  41984 S   0.3   3.0   2:13.55 node",
      "    702 www-data  20   0   55860   5512   3840 S   0.0   0.3   0:00.04 nginx",
      "    703 www-data  20   0   55860   5384   3712 S   0.0   0.3   0:00.03 nginx",
    ]);
  });

  it("are programs in /usr/bin", () => {
    expect(createShell().run("which ps top pgrep pkill").stdout).toBe(lines("/usr/bin/ps", "/usr/bin/top", "/usr/bin/pgrep", "/usr/bin/pkill"));
  });

  it("widens its lines with w (132 columns) and ww (whole lines), BSD or -w (final review)", () => {
    const sh = createShell();
    const nginx = (cmd: string) => sh.run(cmd).stdout.split("\n").find((l) => l.includes("nginx: master")) ?? "";
    expect(nginx("ps aux").length).toBe(80);
    expect(nginx("ps auxww")).toMatch(/nginx: master process \/usr\/sbin\/nginx -g daemon on; master_process on;$/);
    expect(nginx("ps -efww")).toMatch(/master_process on;$/);
    expect(nginx("ps -ef -w").length).toBe(Math.min(132, nginx("ps -efww").length));
  });

});
