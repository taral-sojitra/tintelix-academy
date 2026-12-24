import { describe, expect, it } from "vitest";
import { createShell } from "./shell";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const lines = (...xs: string[]) => xs.map((x) => `${x}\n`).join("");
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
    expect(sh.run("echo $(date").waiting).toBe("more");
    expect(sh.run(")").stdout).toBe("Sun Nov 1 10:00:00 UTC 2026\n");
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

  it("run if, loops and variables now that the interpreter has them (PR 6)", () => {
    const sh = createShell();
    sh.run(script("#!/bin/bash", "echo one", "if true; then echo yes; fi", "n=2", "echo two $n") + "; chmod +x s.sh");
    expect(outcome(sh.run("./s.sh"))).toEqual(["one\nyes\ntwo 2\n", "", 0]);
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

describe("scripts through the interpreter (PR 6)", () => {
  const write = (sh: ReturnType<typeof createShell>, name: string, ...body: string[]) => {
    sh.run(`printf '%s\\n' ${body.map((l) => `'${l.replace(/'/g, "'\\''")}'`).join(" ")} > ${name} && chmod +x ${name}`);
  };

  it("runs a script's commands until a syntax error, with bash's two lines", () => {
    const sh = createShell();
    write(sh, "tok.sh", "#!/bin/bash", "echo a", "fi", "echo b");
    expect(outcome(sh.run("./tok.sh"))).toEqual(["a\n", "./tok.sh: line 3: syntax error near unexpected token `fi'\n./tok.sh: line 3: `fi'\n", 2]);
    write(sh, "broken.sh", "#!/bin/bash", "echo one", "if true; then", "  echo two", "echo three");
    expect(outcome(sh.run("./broken.sh"))).toEqual(["one\n", "./broken.sh: line 6: syntax error: unexpected end of file\n", 2]);
    write(sh, "nodo.sh", "#!/bin/bash", "echo a", "for x in 1 2", "echo $x", "done");
    expect(outcome(sh.run("./nodo.sh"))).toEqual(["a\n", "./nodo.sh: line 4: syntax error near unexpected token `echo'\n./nodo.sh: line 4: `echo $x'\n", 2]);
    sh.run(`echo 'echo "unterminated' > quote.sh`);
    expect(outcome(sh.run("bash quote.sh"))).toEqual(["", "quote.sh: line 1: unexpected EOF while looking for matching `\"'\n", 2]);
  });

  it("passes arguments: $#, $1, \"$@\", shift, $0, exit N", () => {
    const sh = createShell();
    write(sh, "args.sh", "#!/bin/bash", 'echo "args: $# first: $1 all: $@"', 'for a in "$@"; do echo "[$a]"; done', "shift", 'echo "after shift: $1"', 'echo "script: $0"', "exit 4");
    expect(outcome(sh.run('./args.sh "Power Bank" b c'))).toEqual([lines("args: 3 first: Power Bank all: Power Bank b c", "[Power Bank]", "[b]", "[c]", "after shift: b", "script: ./args.sh"), "", 4]);
    expect(sh.run("echo $0").stdout).toBe("-bash\n");
  });

  it("names errors by script and line", () => {
    const sh = createShell();
    write(sh, "spaces.sh", "#!/bin/bash", "name = Ada", 'echo "name is $name"');
    expect(outcome(sh.run("./spaces.sh"))).toEqual(["name is \n", "./spaces.sh: line 2: name: command not found\n", 0]);
    write(sh, "div.sh", "#!/bin/bash", "echo $((1/0))", "echo after");
    expect(outcome(sh.run("./div.sh"))).toEqual(["after\n", './div.sh: line 2: 1/0: division by 0 (error token is "0")\n', 0]);
    write(sh, "nounset.sh", "#!/bin/bash", "set -u", 'echo "$NOPE"', "echo after");
    expect(outcome(sh.run("./nounset.sh"))).toEqual(["", "./nounset.sh: line 3: NOPE: unbound variable\n", 1]);
    write(sh, "sete.sh", "#!/bin/bash", "set -e", "echo start", "ls /nope", "echo never");
    expect(outcome(sh.run("./sete.sh"))).toEqual(["start\n", "ls: cannot access '/nope': No such file or directory\n", 2]);
  });

  it("runs a file with no #! line as bash", () => {
    const sh = createShell();
    sh.run("echo 'echo hello from $0' > hi && chmod +x hi");
    expect(outcome(sh.run("./hi"))).toEqual(["hello from ./hi\n", "", 0]);
  });

  it("bash -c names errors bash: line 1, and bash -x traces", () => {
    const sh = createShell();
    expect(outcome(sh.run("bash -c 'echo a; nope'"))).toEqual(["a\n", "bash: line 1: nope: command not found\n", 127]);
    expect(outcome(sh.run("bash -c 'echo a; fi'"))).toEqual(["", "bash: -c: line 1: syntax error near unexpected token `fi'\nbash: -c: line 1: `echo a; fi'\n", 2]);
    expect(outcome(sh.run("bash -c 'if true; then echo yes'"))).toEqual(["", "bash: -c: line 2: syntax error: unexpected end of file\n", 2]);
    write(sh, "t.sh", "echo $1", "x=2");
    expect(outcome(sh.run("bash -x t.sh hi"))).toEqual(["hi\n", "+ echo hi\n+ x=2\n", 0]);
  });

  it("takes more lines at a > prompt until the command is whole", () => {
    const sh = createShell();
    const typed = ["cat > ~/hi.sh <<'EOF'", "#!/bin/bash", 'echo "Hello, $USER"', "EOF"].map((l) => sh.run(l));
    expect(typed.map((r) => [r.prompt, r.waiting])).toEqual([
      ["dev@shop-server:~$ ", "more"],
      ["> ", "more"],
      ["> ", "more"],
      ["> ", undefined],
    ]);
    expect(sh.run("cat ~/hi.sh; bash ~/hi.sh").stdout).toBe(lines("#!/bin/bash", 'echo "Hello, $USER"', "Hello, dev"));
    expect(["for f in a b", "do echo $f", "done"].map((l) => sh.run(l).stdout)).toEqual(["", "", "a\nb\n"]);
  });

  it("drops pending input on Ctrl+C", () => {
    const sh = createShell();
    sh.run("if true");
    const c = sh.cancelInput();
    expect([c.prompt, c.line, c.exit, sh.prompt()]).toEqual(["> ", "^C", 130, "dev@shop-server:~$ "]);
    expect(sh.run("echo ok").stdout).toBe("ok\n");
  });

  it("clears pending input after a syntax error", () => {
    const sh = createShell();
    sh.run("if true; then");
    const r = sh.run("fi");
    expect([r.stderr, r.exit, r.waiting, sh.prompt()]).toEqual(["bash: syntax error near unexpected token `fi'\n", 2, undefined, "dev@shop-server:~$ "]);
  });
});

