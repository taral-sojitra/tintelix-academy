import type { ShellTask } from "@tintelix/schema";
import { describe, expect, it } from "vitest";
import { checkShellTask } from "./check";
import { createShell } from "./shell";

const task = (over: Partial<ShellTask>): ShellTask => ({ id: "t", prompt: "p", starter: "ls", hint: "h", solution: "cd / && ls", check: "output", ...over }) as ShellTask;
const after = (t: ShellTask, ...lines: string[]) => {
  const sh = createShell();
  const results = lines.map((l) => sh.run(l));
  return checkShellTask(t, sh, results.at(-1) ?? null);
};

describe("checkShellTask", () => {
  it("asks for a command before checking", () => {
    expect(after(task({}))).toEqual({ ok: false, kind: "output", message: "Run a command to check it." });
  });

  it("passes the same output however it was reached, and shows both when it differs", () => {
    expect(after(task({}), "ls /")).toEqual({ ok: true });
    expect(after(task({}), "cd /", "ls")).toEqual({ ok: true });
    const wrong = after(task({}), "ls");
    expect(wrong).toMatchObject({ ok: false, kind: "output", message: "The output isn't the one the task wants.", got: "shop\n" });
    expect(wrong.ok ? "" : wrong.want).toContain("bin   dev  home");
  });

  it("accepts paths printed from another folder or spelled another way, when they name the same files", () => {
    const sh = task({ solution: "find ~ -name '*.sh'" });
    expect(after(sh, "find . -name '*.sh'")).toEqual({ ok: true });
    expect(after(sh, "find shop -name '*.sh'")).toEqual({ ok: true });
    expect(after(sh, "cd ~/shop && find . -name '*.sh'")).toEqual({ ok: true });
    expect(after(task({ solution: "grep -rl shop-api ~/shop" }), "cd ~/shop && grep -rl shop-api .")).toEqual({ ok: true });
    expect(after(task({ solution: "wc -l ~/shop/data/orders.csv" }), "cd ~/shop && wc -l data/orders.csv")).toEqual({ ok: true });
    expect(after(sh, "find ~ -name '*.csv'").ok).toBe(false);
    expect(after(task({ solution: "ls ~/shop/data" }), "cd ~/shop/data && ls")).toEqual({ ok: true });
  });

  it("compares which processes run and how services stand, not their PIDs (Review Focus 5)", () => {
    const stop = task({ check: "processes", solution: "kill -STOP 1488" });
    expect(after(stop, "kill -STOP 1488")).toEqual({ ok: true });
    expect(after(stop, "pgrep -a python3")).toEqual({ ok: false, kind: "processes", message: "python3 /opt/reports/export.py (PID 1488) is still running; it should be stopped." });
    const gone = task({ check: "processes", solution: "kill 1488" });
    expect(after(gone, "pkill -f export.py")).toEqual({ ok: true });
    expect(after(gone, "ps")).toEqual({ ok: false, kind: "processes", message: "python3 /opt/reports/export.py (PID 1488) is still running." });
    const restart = task({ check: "processes", solution: "sudo systemctl restart nginx" });
    expect(after(restart, "sleep 5", "sudo systemctl restart nginx")).toEqual({ ok: true });
    expect(after(restart, "systemctl status nginx")).toEqual({ ok: false, kind: "processes", message: "nginx: master process /usr/sbin/nginx -g daemon on; master_process on; (PID 701) hasn't been restarted." });
    const stopApi = task({ check: "processes", solution: "sudo systemctl stop shop-api" });
    expect(after(stopApi, "sudo kill 812")).toEqual({ ok: true });
    expect(after(task({ check: "processes", solution: "sudo kill -9 812" }), "sudo kill 812")).toEqual({ ok: false, kind: "processes", message: "/usr/bin/node /srv/shop-api/server.js isn't running yet." });
    expect(after(task({ check: "processes", solution: "sudo systemctl disable shop-api" }), "ls")).toEqual({ ok: false, kind: "processes", message: "shop-api.service is enabled; it should be disabled." });
    expect(after(task({ check: "processes", solution: "sudo kill -9 701" }), "sudo systemctl stop nginx")).toEqual({ ok: false, kind: "processes", message: "nginx: master process /usr/sbin/nginx -g daemon on; master_process on; (PID 701) ended on SIGTERM, which lets it tidy up first; it should be killed outright, with SIGKILL." });
  });

  it("compares a crontab by its lines, not its spacing", () => {
    const t = task({ check: "files", paths: ["/var/spool/cron/crontabs/dev"], solution: "echo '30 2 * * * /home/dev/shop/scripts/backup.sh' | crontab -" });
    expect(after(t, "echo '30  2 * * *   /home/dev/shop/scripts/backup.sh' | crontab -")).toEqual({ ok: true });
    expect(after(t, "echo '30 3 * * * /home/dev/shop/scripts/backup.sh' | crontab -").ok).toBe(false);
  });

  it("compares a crontab by when and what cron runs, so names, lists and ~ count", () => {
    const weekdays = task({ check: "files", paths: ["/var/spool/cron/crontabs/dev"], solution: "echo '0 9 * * 1-5 /home/dev/shop/scripts/backup.sh' | crontab -" });
    expect(after(weekdays, "echo '0 09 * * mon-fri /home/dev/shop/scripts/backup.sh' | crontab -")).toEqual({ ok: true });
    expect(after(weekdays, "echo '0 9 * * 1,2,3,4,5 ~/shop/scripts/backup.sh' | crontab -")).toEqual({ ok: true });
    expect(after(weekdays, "echo '0 9 * * 1-6 /home/dev/shop/scripts/backup.sh' | crontab -").ok).toBe(false);
    expect(after(weekdays, "echo '0 9 * * 1-5 /home/dev/shop/scripts/other.sh' | crontab -").ok).toBe(false);
    const sunday = task({ check: "files", paths: ["/var/spool/cron/crontabs/dev"], solution: "echo '0 3 * * 0 date' | crontab -" });
    expect(after(sunday, "echo '0 3 * * 7 date' | crontab -")).toEqual({ ok: true });
  });

  it("tells a process killed outright from one asked to stop, in a processes task (final review)", () => {
    const t = task({ check: "processes", solution: "sudo kill -9 703" });
    expect(after(t, "sudo kill -9 703")).toEqual({ ok: true });
    const term = after(t, "sudo kill 703");
    expect(term.ok).toBe(false);
    expect(term.ok ? "" : term.message).toBe("nginx: worker process (PID 703) ended on SIGTERM, which lets it tidy up first; it should be killed outright, with SIGKILL.");
    const asked = task({ check: "processes", solution: "sudo kill 703" });
    expect(after(asked, "sudo kill -QUIT 703")).toEqual({ ok: true });
    const killed = after(asked, "sudo kill -9 703");
    expect(killed.ok ? "" : killed.message).toBe("nginx: worker process (PID 703) was killed outright, with SIGKILL; it should be asked to stop, so it can tidy up first.");
  });

  it("compares variables by value and by whether they're exported (PR 6)", () => {
    const t = task({ check: "environment", variables: ["SHOP_ENV"], solution: "export SHOP_ENV=staging" });
    expect(after(t, "export SHOP_ENV=staging")).toEqual({ ok: true });
    expect(after(t, "SHOP_ENV=staging; export SHOP_ENV")).toEqual({ ok: true });
    expect(after(t, "ls")).toEqual({ ok: false, kind: "environment", message: "SHOP_ENV isn't set." });
    expect(after(t, "SHOP_ENV=staging")).toEqual({ ok: false, kind: "environment", message: "SHOP_ENV is set but not exported, so programs you start won't see it." });
    expect(after(t, "export SHOP_ENV=dev")).toEqual({ ok: false, kind: "environment", message: "SHOP_ENV is dev; it should be staging." });
    const local = task({ check: "environment", variables: ["X"], solution: "X=1" });
    expect(after(local, "export X=1")).toEqual({ ok: false, kind: "environment", message: "X is exported; it should stay in this shell." });
    const gone = task({ check: "environment", variables: ["LANG"], solution: "unset LANG" });
    expect(after(gone, "ls")).toEqual({ ok: false, kind: "environment", message: "LANG is still set; it should be unset." });
    const path = task({ check: "environment", variables: ["PATH"], solution: 'export PATH="$PATH:/opt/reports"' });
    expect(after(path, "PATH=$PATH:/opt/reports")).toEqual({ ok: true });
  });

  it("checks a script by running it, whatever it's written like (PR 6)", () => {
    const t = task({ check: "script", paths: ["~/greet.sh"], probes: ["~/greet.sh Ada", "~/greet.sh"], solution: `printf '#!/bin/bash\\necho "Hello, \${1:-world}"\\n' > ~/greet.sh && chmod +x ~/greet.sh` });
    expect(after(t, `printf '#!/bin/bash\\necho "Hello, \${1:-world}"\\n' > ~/greet.sh && chmod +x ~/greet.sh`)).toEqual({ ok: true });
    expect(after(t, "cat > ~/greet.sh <<'EOF'", 'name=${1:-world}', 'echo "Hello, $name"', "EOF", "chmod 755 ~/greet.sh")).toEqual({ ok: true });
    expect(after(t, "ls")).toEqual({ ok: false, kind: "script", message: "~/greet.sh doesn't exist yet." });
    const noexec = after(t, `echo 'echo "Hello, \${1:-world}"' > ~/greet.sh`);
    expect(noexec).toMatchObject({ ok: false, kind: "script", message: "`~/greet.sh Ada` exits with 126; it should exit with 0." });
    const wrong = after(t, `echo 'echo "Hi, $1"' > ~/greet.sh && chmod +x ~/greet.sh`);
    expect(wrong).toEqual({ ok: false, kind: "script", message: "`~/greet.sh Ada` prints something else.", want: "Hello, Ada\n", got: "Hi, Ada\n" });
  });

  it("quotes the error when the command failed and printed nothing", () => {
    expect(after(task({}), "ls /log")).toEqual({ ok: false, kind: "error", message: "It printed: ls: cannot access '/log': No such file or directory" });
  });

  it("checks the folder without naming it", () => {
    const t = task({ check: "folder", solution: "cd /var/log/shop" });
    expect(after(t, "cd /var/log/shop")).toEqual({ ok: true });
    expect(after(t, "cd /var", "cd log/shop")).toEqual({ ok: true });
    expect(after(t, "cd ~/shop")).toEqual({ ok: false, kind: "folder", message: "You're in ~/shop. This task ends in another folder." });
  });

  it("compares files: existence, mode, owner and contents, first difference first", () => {
    const t = task({ check: "files", paths: ["~/note.txt"], solution: "echo hello > ~/note.txt" });
    expect(after(t, "pwd")).toEqual({ ok: false, kind: "files", message: "~/note.txt doesn't exist yet." });
    expect(after(t, "echo hello > ~/note.txt")).toEqual({ ok: true });
    expect(after(t, "echo bye > ~/note.txt")).toEqual({ ok: false, kind: "files", message: "~/note.txt has different contents.", want: "hello\n", got: "bye\n" });
    const gone = task({ check: "files", paths: ["~/shop/README.md"], solution: "pwd" });
    expect(after(gone, "echo x > ~/shop/README.md")).toMatchObject({ ok: false, message: "~/shop/README.md has different contents." });
  });

  it("says which permission bits differ, in words", () => {
    const sh = createShell();
    const ref = createShell();
    sh.fs.lstat("/home/dev/shop/.env")!.mode = 0o640;
    ref.fs.lstat("/home/dev/shop/.env")!.mode = 0o600;
    const t = task({ check: "files", paths: ["~/shop/.env"], solution: "pwd" });
    const fb = checkShellTask(t, sh, sh.run("pwd"), undefined, ref);
    expect(fb).toEqual({ ok: false, kind: "files", message: "Group can still read ~/shop/.env." });
    ref.fs.lstat("/home/dev/shop/.env")!.mode = 0o755;
    expect(checkShellTask(t, sh, sh.run("pwd"), undefined, ref)).toEqual({ ok: false, kind: "files", message: "Owner can't run ~/shop/.env yet; group can't run ~/shop/.env yet; others can't read ~/shop/.env yet; others can't run ~/shop/.env yet." });
  });

  it("checks a file's time last, so touching it counts", () => {
    const t = task({ check: "files", paths: ["~/shop/README.md"], solution: "pwd" });
    const sh = createShell();
    const ref = createShell();
    ref.fs.touch("/home/dev/shop/README.md", ref.who(), ref.now, { umask: 2, create: true });
    expect(checkShellTask(t, sh, sh.run("pwd"), undefined, ref)).toEqual({ ok: false, kind: "files", message: "~/shop/README.md still shows Oct 20 09:30; it should show Nov  1 10:00." });
    sh.now += 60;
    sh.fs.touch("/home/dev/shop/README.md", sh.who(), sh.now, { umask: 2, create: true });
    expect(checkShellTask(t, sh, sh.run("pwd"), undefined, ref)).toEqual({ ok: true });
    const untouched = createShell();
    expect(checkShellTask(t, sh, sh.run("pwd"), undefined, untouched)).toEqual({ ok: false, kind: "files", message: "~/shop/README.md shows Nov  1 10:01; it should still show Oct 20 09:30." });
  });

  it("names a special bit that differs, when nothing else does", () => {
    const sh = createShell();
    const ref = createShell();
    ref.fs.lstat("/home/dev/shop/data")!.mode = 0o1755;
    const t = task({ check: "files", paths: ["~/shop/data"], solution: "pwd" });
    expect(checkShellTask(t, sh, sh.run("pwd"), undefined, ref)).toEqual({ ok: false, kind: "files", message: "~/shop/data doesn't have the sticky bit yet." });
    sh.fs.lstat("/home/dev/shop/data")!.mode = 0o5755;
    expect(checkShellTask(t, sh, sh.run("pwd"), undefined, ref)).toEqual({ ok: false, kind: "files", message: "~/shop/data still has the setuid bit." });
  });

  it("reads ~ and relative task paths as the lesson's starting user, even with a root shell open (final review)", () => {
    const t = task({ check: "files", paths: ["~/shop/README.md"], solution: "sudo chown www-data:www-data ~/shop/README.md" });
    const sh = createShell();
    expect(checkShellTask(t, sh, sh.run("sudo -i"))).toEqual({ ok: false, kind: "files", message: "~/shop/README.md belongs to dev; it should belong to www-data." });
    expect(checkShellTask(t, sh, sh.run("chown www-data:www-data ~/shop/README.md")).ok).toBe(false);
    expect(checkShellTask(t, sh, sh.run("chown www-data:www-data /home/dev/shop/README.md"))).toEqual({ ok: true });
  });
});

describe("checkShellTask across machines", () => {
  it("compares a file on the server a laptop task names as host:path (Review Focus 4)", () => {
    const t = task({ check: "files", paths: ["shop-server:~/.ssh/authorized_keys"], solution: "ssh-keygen -q -t ed25519 -f ~/.ssh/ci -N '' && ssh-copy-id -i ~/.ssh/ci.pub shop-server" });
    const start = { machine: "laptop" as const };
    const sh = createShell(start);
    const before = checkShellTask(t, sh, sh.run("ls"), start);
    expect(before).toMatchObject({ ok: false, kind: "files", message: "shop-server:~/.ssh/authorized_keys has different contents." });
    sh.run("ssh-keygen -q -t ed25519 -f ~/.ssh/other -N ''");
    sh.run("ssh-keygen -q -t ed25519 -f ~/.ssh/ci -N ''");
    expect(checkShellTask(t, sh, sh.run("ssh-copy-id -i ~/.ssh/ci.pub shop-server"), start)).toEqual({ ok: true });
  });
});
