import { describe, expect, it } from "vitest";
import { createShell } from "./shell";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const notes = (r: { chunks: { stream: string; text: string }[] }) => r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("");
const script = (...lines: string[]) => lines.map((l, i) => `echo '${l}' ${i ? ">>" : ">"} s.sh`).join("; ");

describe("command substitution", () => {
  it("puts a command's output into the line, quoted or split", () => {
    const sh = createShell();
    expect(sh.run('echo "$(date +%F)"').stdout).toBe("2026-11-01\n");
    expect(sh.run('echo "today is $(date +%A)"').stdout).toBe("today is Sunday\n");
    expect(sh.run("echo $(echo a   b)").stdout).toBe("a b\n");
    expect(sh.run("echo \"$(echo 'a   b')\"").stdout).toBe("a   b\n");
    expect(sh.run("echo x$(echo)y").stdout).toBe("xy\n");
  });

  it("runs in a subshell: a cd inside doesn't move you", () => {
    const sh = createShell();
    expect(sh.run("echo $(cd /tmp && pwd); pwd").stdout).toBe("/tmp\n/home/dev\n");
  });

  it("shows the inner command's errors and reads $$", () => {
    const sh = createShell();
    expect(outcome(sh.run("echo [$(nope)]"))).toEqual(["[]\n", "bash: nope: command not found\n", 0]);
    expect(sh.run("echo $$").stdout).toBe("1467\n");
    expect(sh.run("echo '$(date)'").stdout).toBe("$(date)\n");
    expect(sh.run("echo $(date").stderr).toBe("bash: unexpected EOF while looking for matching `)'\n");
  });
});

describe("scripts", () => {
  it("run line by line, with bash's line numbers in errors", () => {
    const sh = createShell();
    sh.run(script("#!/bin/bash", "# a comment", "echo one", "nope", "echo two") + "; chmod +x s.sh");
    expect(outcome(sh.run("./s.sh"))).toEqual(["one\ntwo\n", "./s.sh: line 4: nope: command not found\n", 0]);
    expect(outcome(sh.run("bash s.sh"))).toEqual(["one\ntwo\n", "s.sh: line 4: nope: command not found\n", 0]);
  });

  it("stop at the first failure under set -e", () => {
    const sh = createShell();
    sh.run(script("#!/bin/bash", "set -e", "echo one", "cd /nope", "echo two") + "; chmod +x s.sh");
    expect(outcome(sh.run("./s.sh"))).toEqual(["one\n", "./s.sh: line 4: cd: /nope: No such file or directory\n", 1]);
  });

  it("keep their own folder: a cd inside a script doesn't move you", () => {
    const sh = createShell();
    sh.run(script("#!/bin/bash", "cd /tmp", "pwd") + "; chmod +x s.sh");
    expect(sh.run("./s.sh").stdout).toBe("/tmp\n");
    expect(sh.run("pwd").stdout).toBe("/home/dev\n");
  });

  it("still need an x bit to run by path", () => {
    const sh = createShell();
    sh.run(script("#!/bin/bash", "echo one"));
    expect(sh.run("./s.sh").stderr).toBe("bash: ./s.sh: Permission denied\n");
    expect(sh.run("bash s.sh").stdout).toBe("one\n");
  });

  it("stop with a note at what the Bash scripting lesson brings", () => {
    const sh = createShell();
    sh.run(script("#!/bin/bash", "echo one", "if true; then echo yes; fi", "echo two") + "; chmod +x s.sh");
    const r = sh.run("./s.sh");
    expect(outcome(r)).toEqual(["one\n", "", 1]);
    expect(notes(r)).toMatch(/Bash scripting lesson/);
  });
});

describe("bash -c and sh -c", () => {
  it("run a line, naming errors as each shell does", () => {
    const sh = createShell();
    expect(outcome(sh.run("bash -c 'echo hi; nope'"))).toEqual(["hi\n", "bash: line 1: nope: command not found\n", 127]);
    expect(outcome(sh.run("sh -c 'nope'"))).toEqual(["", "sh: 1: nope: not found\n", 127]);
    expect(outcome(sh.run("/bin/sh -c /home/dev/shop/scripts/backup.sh"))).toEqual(["", "/bin/sh: 1: /home/dev/shop/scripts/backup.sh: Permission denied\n", 126]);
    expect(outcome(sh.run("sh -c 'echo hi > /etc/x'"))).toEqual(["", "sh: 1: cannot create /etc/x: Permission denied\n", 2]);
    expect(sh.run("which bash sh").stdout).toBe("/usr/bin/bash\n/usr/bin/sh\n");
  });
});
