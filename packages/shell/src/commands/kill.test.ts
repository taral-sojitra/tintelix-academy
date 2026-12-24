import { describe, expect, it } from "vitest";
import { createShell } from "../shell";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const notes = (r: { chunks: { stream: string; text: string }[] }) => r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("");
const lines = (...xs: string[]) => xs.map((x) => `${x}\n`).join("");

describe("kill", () => {
  it("asks with TERM, so export.py removes its lock; KILL gives it no time to (Review Focus 3)", () => {
    const sh = createShell();
    expect(outcome(sh.run("kill 1488"))).toEqual(["", "", 0]);
    expect(sh.run("pgrep python3").exit).toBe(1);
    expect(sh.run("ls /tmp").stdout).toBe("");
    const hard = createShell();
    expect(outcome(hard.run("kill -9 1488"))).toEqual(["", "", 0]);
    expect(hard.run("pgrep python3").exit).toBe(1);
    expect(hard.run("ls /tmp").stdout).toBe("export.lock\n");
    for (const spec of ["-KILL", "-SIGKILL", "-s KILL", "-n 9", "-s 9"]) {
      const sh2 = createShell();
      sh2.run(`kill ${spec} 1488`);
      expect(sh2.run("ls /tmp").stdout, spec).toBe("export.lock\n");
    }
  });

  it("pauses with STOP and resumes with CONT", () => {
    const sh = createShell();
    sh.run("kill -STOP 1488");
    expect(sh.run("ps -o stat= -p 1488").stdout).toBe("T\n");
    sh.run("sleep 1h");
    expect(sh.run("ps -o time= -p 1488").stdout).toBe("00:19:55\n");
    sh.run("kill -CONT 1488");
    expect(sh.run("ps -o stat= -p 1488").stdout).toBe("R\n");
  });

  it("refuses other users' processes, and sudo kill sends them through /usr/bin/kill (Review Focus 2)", () => {
    const sh = createShell();
    const r = sh.run("kill 812");
    expect(outcome(r)).toEqual(["", "bash: kill: (812) - Operation not permitted\n", 1]);
    expect(notes(r)).toBe("812 is node, run by www-data: you may signal only your own processes, and root any (sudo kill).\n");
    expect(sh.run("kill 1").stderr).toBe("bash: kill: (1) - Operation not permitted\n");
    expect(outcome(sh.run("sudo kill 999999"))).toEqual(["", "kill: (999999): No such process\n", 1]);
    expect(sh.run("sudo kill 812").exit).toBe(0);
    expect(sh.run("pgrep node").exit).toBe(1);
  });

  it("leaves PID 1, kernel threads and the shell you type in standing", () => {
    const sh = createShell();
    for (const line of ["sudo kill 1", "sudo kill -9 1", "sudo kill -9 2", "kill 1467"]) expect(sh.run(line).exit, line).toBe(0);
    expect(sh.run("ps -o pid= -p 1,2,1467").stdout).toBe(lines("      1", "      2", "   1467"));
    expect(notes(sh.run("kill -9 1467"))).toMatch(/the shell you're typing in/);
    expect(sh.run("ps -o pid= -p 1467").stdout).toBe("   1467\n");
  });

  it("reloads nginx on HUP with new workers, and the master replaces a killed one", () => {
    const sh = createShell();
    sh.run("sudo kill -HUP 701");
    expect(sh.run("pgrep -a nginx").stdout).toBe(lines("701 nginx: master process /usr/sbin/nginx -g daemon on; master_process on;", "2041 nginx: worker process", "2042 nginx: worker process"));
    const sh2 = createShell();
    sh2.run("sudo kill -9 703");
    expect(sh2.run("pgrep nginx").stdout).toBe(lines("701", "702", "2041"));
    const sh3 = createShell();
    sh3.run("sudo kill 701");
    expect(sh3.run("pgrep nginx").exit).toBe(1);
  });

  it("names signals and lists them", () => {
    const sh = createShell();
    expect(sh.run("kill -l TERM").stdout).toBe("15\n");
    expect(sh.run("kill -l 9").stdout).toBe("KILL\n");
    expect(sh.run("kill -l SIGKILL").stdout).toBe("9\n");
    const table = sh.run("kill -l").stdout.split("\n");
    expect(table[0]).toBe(" 1) SIGHUP\t 2) SIGINT\t 3) SIGQUIT\t 4) SIGILL\t 5) SIGTRAP");
    expect(table[2]).toBe("11) SIGSEGV\t12) SIGUSR2\t13) SIGPIPE\t14) SIGALRM\t15) SIGTERM");
    expect(table[12]).toBe("63) SIGRTMAX-1\t64) SIGRTMAX\t");
    expect(outcome(sh.run("kill -l 99"))).toEqual(["", "bash: kill: 99: invalid signal specification\n", 1]);
  });

  it("names its failures as bash does", () => {
    const sh = createShell();
    expect(outcome(sh.run("kill 999999"))).toEqual(["", "bash: kill: (999999) - No such process\n", 1]);
    expect(sh.run("kill abc").stderr).toBe("bash: kill: abc: arguments must be process or job IDs\n");
    expect(sh.run("kill -FOO 1488").stderr).toBe("bash: kill: FOO: invalid signal specification\n");
    expect(sh.run("kill %1").stderr).toBe("bash: kill: %1: no such job\n");
    expect(outcome(sh.run("kill"))).toEqual(["", "kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]\n", 2]);
    expect(sh.run("kill -0 1488").exit).toBe(0);
    expect(sh.run("pgrep python3").stdout).toBe("1488\n");
  });
});

describe("pkill", () => {
  it("signals processes by name, and says which it couldn't", () => {
    const sh = createShell();
    expect(outcome(sh.run("pkill -f export.py"))).toEqual(["", "", 0]);
    expect(sh.run("ls /tmp").stdout).toBe("");
    expect(createShell().run("pkill -e python3").stdout).toBe("python3 killed (pid 1488)\n");
    expect(outcome(createShell().run("pkill nginx"))).toEqual(["", lines("pkill: killing pid 701 failed: Operation not permitted", "pkill: killing pid 702 failed: Operation not permitted", "pkill: killing pid 703 failed: Operation not permitted"), 1]);
    const hard = createShell();
    hard.run("pkill -9 python3");
    expect(hard.run("ls /tmp").stdout).toBe("export.lock\n");
    expect(createShell().run("pkill nothing").exit).toBe(1);
    expect(createShell().run("pkill").exit).toBe(2);
  });

  it("is a program, with kill, in /usr/bin", () => {
    expect(createShell().run("which kill pkill").stdout).toBe("/usr/bin/kill\n/usr/bin/pkill\n");
  });

  it("lets an nginx worker ignore HUP, as nginx's workers do (final review)", () => {
    const sh = createShell();
    sh.run("sudo kill -HUP 703");
    expect(sh.run("pgrep -a nginx").stdout).toBe(lines("701 nginx: master process /usr/sbin/nginx -g daemon on; master_process on;", "702 nginx: worker process", "703 nginx: worker process"));
  });

  it("lets nginx quit gracefully on QUIT, leaving its unit inactive, not failed (final review)", () => {
    const sh = createShell();
    sh.run("sudo kill -QUIT 701");
    expect(sh.run("pgrep nginx").exit).toBe(1);
    expect(outcome(sh.run("systemctl is-active nginx"))).toEqual(["inactive\n", "", 3]);
  });

  it("makes sshd, PostgreSQL and cron reload on HUP, not exit (final review)", () => {
    const sh = createShell();
    const before = sh.run("ps -e -o pid=").stdout;
    sh.run("sudo kill -HUP 601 640 653 548");
    expect(sh.run("ps -e -o pid=").stdout).toBe(before);
    expect(sh.run("systemctl is-active ssh postgresql@16-main cron").stdout).toBe("active\nactive\nactive\n");
    sh.run("sudo systemctl reload ssh");
    expect(sh.run("ps -e -o pid=").stdout).toBe(before);
  });

  it("keeps your own SSH session open when you signal it, with a note (final review)", () => {
    const sh = createShell();
    const r = sh.run("kill 1466");
    expect(outcome(r)).toEqual(["", "", 0]);
    expect(notes(r)).toContain("your connection would close");
    expect(sh.run("ps -o pid,ppid,cmd -p 1466,1467").stdout).toBe(lines("    PID    PPID CMD", "   1466    1402 sshd: dev@pts/0", "   1467    1466 -bash"));
  });

});
