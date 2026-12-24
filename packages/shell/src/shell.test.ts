import { describe, expect, it } from "vitest";
import { createShell, explainLine } from "./shell";

const run = (line: string, sh = createShell()) => sh.run(line);
const notes = (r: ReturnType<typeof run>) => r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("");

describe("moving around", () => {
  it("starts at home and resolves paths as bash does (Review Focus 2)", () => {
    expect(run("pwd").stdout).toBe("/home/dev\n");
    expect(run("cd /var//log/ && pwd").stdout).toBe("/var/log\n");
    expect(run("cd / && cd .. && pwd").stdout).toBe("/\n");
    expect(run("cd /bin && pwd && pwd -P").stdout).toBe("/bin\n/usr/bin\n");
    const sh = createShell();
    sh.run("cd /tmp");
    expect(sh.run("cd -").stdout).toBe("/home/dev\n");
    expect(sh.run("cd ~/shop/data && pwd").stdout).toBe("/home/dev/shop/data\n");
    expect(sh.prompt()).toBe("dev@shop-server:~/shop/data$ ");
    expect(sh.run("cd").cwd).toBe("/home/dev");
  });

  it("refuses folders it can't enter, with bash's words and a note", () => {
    const r = run("cd /root");
    expect([r.stderr, r.exit]).toEqual(["bash: cd: /root: Permission denied\n", 1]);
    expect(notes(r)).toBe("/root is drwx------ root root: entering it needs root, and you are dev.\n");
    expect(run("cd /nope").stderr).toBe("bash: cd: /nope: No such file or directory\n");
    expect(run("cd /etc/hostname").stderr).toBe("bash: cd: /etc/hostname: Not a directory\n");
    expect(run("cd a b").stderr).toBe("bash: cd: too many arguments\n");
    expect(run("pwd -x").stderr).toBe("bash: pwd: -x: invalid option\npwd: usage: pwd [-LP]\n");
  });
});

describe("reading and writing", () => {
  it("refuses files dev can't read, and explains", () => {
    const r = run("cat /etc/shadow");
    expect([r.stderr, r.exit]).toEqual(["cat: /etc/shadow: Permission denied\n", 1]);
    expect(notes(r)).toBe("/etc/shadow is -rw-r----- root shadow: reading it needs root or group shadow, and you are dev.\n");
    expect(run("cat /etc/shadow", createShell({ user: "root" })).exit).toBe(0);
    expect(run("cat /etc").stderr).toBe("cat: /etc: Is a directory\n");
  });

  it("expands variables and remembers the last status", () => {
    expect(run("echo $HOME $USER").stdout).toBe("/home/dev dev\n");
    expect(run('echo "$HOME" \'$HOME\'').stdout).toBe("/home/dev $HOME\n");
    expect(run("cat /nope; echo $?").stdout).toBe("1\n");
    expect(run("echo -n hi").stdout).toBe("hi");
    expect(run("echo -z").stdout).toBe("-z\n");
  });

  it("redirects into files dev may write, and refuses others", () => {
    const sh = createShell();
    expect(sh.run("echo hi > ~/note.txt && cat ~/note.txt").stdout).toBe("hi\n");
    const n = sh.fs.lstat("/home/dev/note.txt")!;
    expect([n.mode, n.uid, n.gid]).toEqual([0o664, 1000, 1000]);
    sh.run("echo again >> ~/note.txt");
    expect(sh.run("cat ~/note.txt").stdout).toBe("hi\nagain\n");
    const denied = sh.run("echo x > /etc/x");
    expect([denied.stderr, denied.exit]).toEqual(["bash: /etc/x: Permission denied\n", 1]);
    expect(notes(denied)).toBe("/etc is drwxr-xr-x root root: adding files to it needs root, and you are dev.\n");
    expect(sh.fs.lstat("/etc/x")).toBeUndefined();
    expect(sh.run("cat /nope 2> ~/err.txt; cat ~/err.txt").stdout).toBe("cat: /nope: No such file or directory\n");
    expect(sh.run("cat /nope > ~/both.txt 2>&1; cat ~/both.txt").stdout).toBe("cat: /nope: No such file or directory\n");
  });

  it("runs the next command after && only on success, and after || only on failure", () => {
    expect(run("cat /nope && echo yes").stdout).toBe("");
    expect(run("cat /nope || echo no").stdout).toBe("no\n");
    expect(run("pwd && echo yes || echo no").stdout).toBe("/home/dev\nyes\n");
  });

  it("pipes output into the next command, and reads files in with <", () => {
    expect(run("echo hi | cat").stdout).toBe("hi\n");
    expect(run("cat < /etc/hostname").stdout).toBe("shop-server\n");
    expect(run("cat < /nope").stderr).toBe("bash: /nope: No such file or directory\n");
  });
});

describe("commands", () => {
  it("finds programs in PATH, and says when a name isn't a command", () => {
    const w = run("which ls cd");
    expect([w.stdout, w.exit]).toEqual(["/usr/bin/ls\n", 1]);
    const v = run("htop -d 5");
    expect([v.stderr, v.exit]).toEqual(["bash: htop: command not found\n", 127]);
    expect(notes(v)).toMatch(/^This practice shell has: (.* )?bash .*cat cd .* ls .*whoami\n$/);
    expect(run("whoami").stdout).toBe("dev\n");
    expect(run("hostname").stdout).toBe("shop-server\n");
    expect(run("help").stdout).toMatch(/^This practice shell has these commands:\n(.*\n)*bash {6}runs a bash script, or a line with -c\n(.*\n)*cat {7}prints files, one after another\n/);
    expect(run("clear").clear).toBe(true);
    const nested = run("/usr/bin/bash");
    expect([nested.stderr, nested.exit]).toEqual(["", 0]);
    expect(notes(nested)).toMatch(/would start another shell/);
  });

  it("asks for more at > when a quote is open, as bash does (PR 6)", () => {
    const sh = createShell();
    const r = sh.run('echo "hi');
    expect([r.stdout, r.stderr, r.waiting, sh.prompt()]).toEqual(["", "", "more", "> "]);
    const done = sh.run('there"');
    expect([done.prompt, done.stdout, done.waiting, sh.prompt()]).toEqual(["> ", "hi\nthere\n", undefined, "dev@shop-server:~$ "]);
  });

  it("treats a blank line as nothing at all (Review Focus 1)", () => {
    const sh = createShell();
    sh.run("cat /nope");
    const r = sh.run("   \t");
    expect([r.chunks, r.exit, sh.status]).toEqual([[], 1, 1]);
  });

  it("runs pasted lines one at a time, dropping \\r (Review Focus 4)", () => {
    const results = createShell().runAll("pwd\r\ncd /tmp\r\npwd");
    expect(results.map((r) => r.line)).toEqual(["pwd", "cd /tmp", "pwd"]);
    expect(results[2]!.stdout).toBe("/tmp\n");
  });
});

describe("explainLine", () => {
  it("says an unquoted glob is replaced by the shell before the command sees it (final review)", () => {
    const glob = "the shell replaces this with the names that match before the command starts; quote it to pass it on as typed";
    const find = explainLine(createShell({ cwd: "/home/dev/shop/data" }), "find . -name *.csv");
    expect(find.find((p) => p.text === "*.csv")).toMatchObject({ note: glob });
    expect(explainLine(createShell(), "ls shop/data/*.csv").find((p) => p.text === "shop/data/*.csv")).toMatchObject({ note: glob });
    expect(explainLine(createShell(), "find . -name '*.csv'").find((p) => p.text === "'*.csv'")!.note).not.toBe(glob);
    expect(explainLine(createShell(), "ls \\*.csv").find((p) => p.text === "\\*.csv")!.note).not.toBe(glob);
  });

  it("labels the command, its operands, redirects and operators", () => {
    const parts = explainLine(createShell(), "cat /etc/hostname > copy.txt && echo done");
    expect(parts.map((p) => [p.text, p.role, p.label])).toEqual([
      ["cat", "command", "command"],
      ["/etc/hostname", "operand", "file"],
      [">", "redirect", "redirect"],
      ["copy.txt", "operand", "file"],
      ["&&", "operator", "and"],
      ["echo", "command", "command"],
      ["done", "operand", "text"],
    ]);
    expect(parts[1]!.note).toBe("an absolute path: it starts at /");
    expect(parts[3]!.note).toBe("the file to write");
    expect(explainLine(createShell(), "vim x")[0]).toMatchObject({ role: "unknown", note: "not a command in this practice shell" });
  });

describe("paths the kernel resolves (final review)", () => {
  it("resolves .. physically, as the kernel does, outside cd's own logical path", () => {
    expect(run("cd /bin && ls ..").stdout).toBe("bin  lib  local  sbin  share\n");
    expect(run("ls /bin/..").stdout).toBe("bin  lib  local  sbin  share\n");
    expect(run("cd /bin && cd -P .. && pwd").stdout).toBe("/usr\n");
    expect(run("cd /bin && cd .. && pwd").stdout).toBe("/\n");
    expect(run("cat /nope/../etc/hostname").stderr).toBe("cat: /nope/../etc/hostname: No such file or directory\n");
  });

  it("needs a folder before a trailing slash or a dot", () => {
    expect(run("cat /etc/hostname/").stderr).toBe("cat: /etc/hostname/: Not a directory\n");
    expect(run("cat /etc/hostname/.").stderr).toBe("cat: /etc/hostname/.: Not a directory\n");
    const sh = createShell();
    expect(sh.run("echo hi > newf/").stderr).toBe("bash: newf/: Is a directory\n");
    expect(sh.fs.lstat("/home/dev/newf")).toBeUndefined();
    sh.run("echo hi > /tmp/newf");
    expect(sh.run("ls /tmp/newf/").stderr).toBe("ls: cannot access '/tmp/newf/': Not a directory\n");
    expect(run("ls -ld /bin/").stdout).toMatch(/^drwxr-xr-x \d+ root root 4096 .* \/bin\/\n$/);
    expect(run("ls -l /bin/").stdout.startsWith("total ")).toBe(true);
  });

  it("refuses cd through a missing folder or a file, even with .. after it", () => {
    expect(run("cd /nope/..").stderr).toBe("bash: cd: /nope/..: No such file or directory\n");
    expect(run("cd /etc/hostname/..").stderr).toBe("bash: cd: /etc/hostname/..: Not a directory\n");
  });
});

describe("running a file without execute permission (final review)", () => {
  it("says that no one may run it until it has an x bit, root included", () => {
    for (const user of ["dev", "root"]) {
      const r = run("/home/dev/shop/scripts/backup.sh", createShell({ user }));
      expect([r.stderr, r.exit]).toEqual(["bash: /home/dev/shop/scripts/backup.sh: Permission denied\n", 126]);
      expect(notes(r)).toBe("/home/dev/shop/scripts/backup.sh is -rw-r--r-- dev dev: no one can run it, root included, until it has an x permission.\n");
    }
  });
});

  it("runs a script once it has its x bit, line by line (PR 5: scripts)", () => {
    const sh = createShell();
    sh.run("chmod u+x shop/scripts/backup.sh");
    const r = sh.run("shop/scripts/backup.sh");
    expect(r.stderr).toContain("shop/scripts/backup.sh: line 4: /var/backups/shop-2026-11-01.sql.gz: Permission denied\n");
    expect(r.exit).toBe(1);
  });

  it("has /dev/null, which swallows what's written and reads empty (Review Focus 4)", () => {
    const sh = createShell();
    expect([sh.run("echo hi > /dev/null").stdout, sh.run("cat /dev/null").stdout, sh.run("echo more >> /dev/null").exit]).toEqual(["", "", 0]);
    expect(sh.run("ls -l /dev/null").stdout).toBe("crw-rw-rw- 1 root root 1, 3 Nov  1 09:00 /dev/null\n");
    const hidden = sh.run("ls /root 2>/dev/null");
    expect([hidden.stdout, hidden.stderr, hidden.exit, notes(hidden)]).toEqual(["", "", 2, ""]);
    expect(notes(sh.run("ls /root 2>&1"))).toContain("listing it needs root");
  });
});

describe("explainLine after the final review", () => {
  it("calls the first line of a longer command unfinished, not a syntax error, and explains the whole command", () => {
    const sh = createShell();
    expect(explainLine(sh, "cat > ~/greet.sh <<'EOF'")).toEqual([
      { text: "cat > ~/greet.sh <<'EOF'", role: "unknown", label: "unfinished", note: "bash shows > because this command goes on below; the breakdown covers all of it once it's finished" },
    ]);
    expect(explainLine(sh, "if [ -f x ]; then").map((p) => p.label)).toEqual(["unfinished"]);
    expect(explainLine(sh, "cat > ~/greet.sh <<'EOF'\necho hi\nEOF").map((p) => [p.text, p.label])).toEqual([
      ["cat", "command"],
      [">", "redirect"],
      ["~/greet.sh", "file"],
      ["<<", "redirect"],
      ["'EOF'", "end marker"],
    ]);
    expect(explainLine(sh, "echo )")[0]!.label).toBe("error");
  });
});
