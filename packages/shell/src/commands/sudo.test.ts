import { describe, expect, it } from "vitest";
import { createShell, explainLine } from "../shell";

const notes = (r: { chunks: { stream: string; text: string }[] }) => r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("");
const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];

describe("sudo", () => {
  it("runs one command as root, without a password on this server, and says so once", () => {
    const sh = createShell();
    const shadow = createShell({ user: "root" }).run("cat /etc/shadow").stdout;
    const first = sh.run("sudo cat /etc/shadow");
    expect(outcome(first)).toEqual([shadow, "", 0]);
    expect(notes(first)).toBe("sudo ran this as root without asking for a password: /etc/sudoers.d/90-cloud-init-users lets dev do that, as cloud images set up their first user.\n");
    expect(notes(sh.run("sudo whoami"))).toBe("");
    expect(sh.run("sudo whoami").stdout).toBe("root\n");
    expect(sh.run("whoami").stdout).toBe("dev\n");
  });

  it("runs as another user with -u, and makes root's files with root's umask", () => {
    const sh = createShell();
    expect(sh.run("sudo -u www-data id").stdout).toBe("uid=33(www-data) gid=33(www-data) groups=33(www-data)\n");
    sh.run("sudo touch /opt/shop.lock");
    expect(sh.run("ls -l /opt/shop.lock").stdout).toBe("-rw-r--r-- 1 root root 0 Nov  1 10:00 /opt/shop.lock\n");
  });

  it("leaves redirects to your own shell, finds no builtins, and hands you back after an error (Review Focus 1)", () => {
    const sh = createShell();
    const hosts = sh.run("cat /etc/hosts").stdout;
    expect(outcome(sh.run('sudo echo "127.0.0.1 shop.local" >> /etc/hosts'))).toEqual(["", "bash: /etc/hosts: Permission denied\n", 1]);
    expect(sh.run("cat /etc/hosts").stdout).toBe(hosts);
    expect(outcome(sh.run("sudo cd /root"))).toEqual(["", 'sudo: cd: command not found\nsudo: "cd" is a shell built-in command, it cannot be run directly.\nsudo: the -s option may be used to run a privileged shell.\nsudo: the -D option may be used to run a command in a specific directory.\n', 1]);
    expect(sh.run("sudo nosuch").stderr).toBe("sudo: nosuch: command not found\n");
    expect(sh.run("sudo cat /nope").stderr).toBe("cat: /nope: No such file or directory\n");
    expect(sh.run("whoami").stdout).toBe("dev\n");
  });

  it("runs echo and pwd from /usr/bin, as the real sudo does (final review)", () => {
    const sh = createShell();
    expect(outcome(sh.run("sudo echo hello"))).toEqual(["hello\n", "", 0]);
    expect(sh.run("sudo pwd").stdout).toBe("/home/dev\n");
  });

  it("refuses an unknown user, and prints its usage with nothing to run", () => {
    const sh = createShell();
    expect(outcome(sh.run("sudo -u nosuch ls"))).toEqual(["", "sudo: unknown user nosuch\nsudo: error initializing audit plugin sudoers_audit\n", 1]);
    const usage = sh.run("sudo");
    expect(usage.exit).toBe(1);
    expect(usage.stderr.split("\n")[0]).toBe("usage: sudo -h | -K | -k | -V");
  });

  it("opens a root shell with -i until exit, and keeps your folder with -s", () => {
    const sh = createShell();
    const r = sh.run("sudo -i");
    expect(r.exit).toBe(0);
    expect(notes(r)).toContain("You're root until you type exit");
    expect([sh.prompt(), sh.cwd, sh.run("whoami").stdout]).toEqual(["root@shop-server:~# ", "/root", "root\n"]);
    expect(outcome(sh.run("exit"))).toEqual(["", "logout\n", 0]);
    expect([sh.prompt(), sh.cwd]).toEqual(["dev@shop-server:~$ ", "/home/dev"]);
    sh.run("cd /tmp");
    sh.run("sudo -s");
    expect([sh.prompt(), sh.cwd]).toEqual(["root@shop-server:/tmp# ", "/tmp"]);
    expect(outcome(sh.run("exit"))).toEqual(["", "", 0]);
    expect(sh.prompt()).toBe("dev@shop-server:/tmp$ ");
  });

  it("is a setuid program in /usr/bin, and its breakdown labels the command it runs", () => {
    const sh = createShell();
    expect(sh.run("ls -l /usr/bin/sudo").stdout).toBe("-rwsr-xr-x 1 root root 282032 Apr  8  2024 /usr/bin/sudo\n");
    expect(explainLine(sh, "sudo -u www-data cat ~/x").map((p) => [p.text, p.label])).toEqual([
      ["sudo", "command"],
      ["-u", "option"],
      ["www-data", "value"],
      ["cat", "command"],
      ["~/x", "file"],
    ]);
  });
});

describe("su and exit", () => {
  it("su needs root's password, which Ubuntu locks; sudo su works", () => {
    const sh = createShell();
    const r = sh.run("su");
    expect(outcome(r)).toEqual(["", "Password: \nsu: Authentication failure\n", 1]);
    expect(notes(r)).toBe("su asks for root's password, and root has none on Ubuntu, so su fails. sudo -i opens a root shell instead.\n");
    sh.run("sudo su");
    expect([sh.prompt(), sh.run("whoami").stdout]).toEqual(["root@shop-server:/home/dev# ", "root\n"]);
    sh.run("exit");
    expect(sh.run("whoami").stdout).toBe("dev\n");
  });

  it("exit in your own shell would close the terminal, so it only says so", () => {
    const r = createShell().run("exit");
    expect(outcome(r)).toEqual(["", "", 0]);
    expect(notes(r)).toBe("exit would close this terminal and log you out; the practice terminal stays open.\n");
  });

  it("keeps each note its own chunk, so each gets its own note: label", () => {
    const r = createShell().run("sudo -i");
    expect(r.chunks.filter((c) => c.stream === "note")).toHaveLength(2);
  });
});

describe("sudo's environment after the final review", () => {
  const SECURE = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/snap/bin";
  const lines = (...xs: string[]) => xs.map((x) => `${x}\n`).join("");

  it("starts sudo -i and sudo -s with sudo's own environment, not your shell's, and gives yours back at exit", () => {
    const sh = createShell();
    sh.run("export SHOP_ENV=staging; Q=1");
    sh.run("sudo -i");
    expect(sh.run('echo "[$SHOP_ENV][$Q]"').stdout).toBe("[][]\n");
    expect(sh.run("printenv PATH HOME USER SUDO_USER SUDO_COMMAND SHLVL").stdout).toBe(lines(SECURE, "/root", "root", "dev", "/bin/bash", "1"));
    expect(sh.run("echo $HOSTNAME").stdout).toBe("shop-server\n");
    sh.run("exit");
    expect(sh.run('echo "[$SHOP_ENV][$Q]"').stdout).toBe("[staging][1]\n");
    sh.run("sudo -s");
    expect(sh.run('echo "[$SHOP_ENV][$Q] $HOME $PWD"').stdout).toBe("[][] /root /home/dev\n");
    sh.run("exit");
    expect(sh.run("echo $PATH").stdout).not.toBe(`${SECURE}\n`);
  });

  it("passes a variable given on sudo's command line, and keeps yours with -E or --preserve-env", () => {
    const sh = createShell();
    sh.run("export SHOP_ENV=staging");
    expect(outcome(sh.run("sudo printenv SHOP_ENV"))).toEqual(["", "", 1]);
    expect(outcome(sh.run("sudo SHOP_ENV=production printenv SHOP_ENV"))).toEqual(["production\n", "", 0]);
    expect(sh.run("sudo -E printenv SHOP_ENV HOME PATH USER").stdout).toBe(lines("staging", "/home/dev", SECURE, "root"));
    expect(sh.run("sudo --preserve-env=SHOP_ENV printenv SHOP_ENV HOME").stdout).toBe(lines("staging", "/root"));
    expect(sh.run("sudo --preserve-env printenv SHOP_ENV HOME").stdout).toBe(lines("staging", "/home/dev"));
    expect(explainLine(sh, "sudo SHOP_ENV=staging printenv SHOP_ENV").slice(0, 3).map((p) => [p.text, p.label, p.note])).toEqual([
      ["sudo", "command", expect.any(String)],
      ["SHOP_ENV=staging", "variable", "sets SHOP_ENV for the command sudo runs"],
      ["printenv", "command", expect.any(String)],
    ]);
  });
});
