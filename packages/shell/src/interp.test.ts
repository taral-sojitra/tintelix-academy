import { describe, expect, it } from "vitest";
import { createShell } from "./shell";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const lines = (...xs: string[]) => xs.map((x) => `${x}\n`).join("");
const out = (line: string) => createShell().run(line).stdout;

describe("the interpreter", () => {
  it("keeps shell variables apart from the environment (Review Focus 2)", () => {
    const sh = createShell();
    expect(outcome(sh.run(`GREETING=hello; bash -c 'echo "[$GREETING]"'`))).toEqual(["[]\n", "", 0]);
    expect(sh.run("echo $GREETING").stdout).toBe("hello\n");
    expect(sh.run(`X=1 bash -c 'echo $X'; echo "[$X]"`).stdout).toBe(lines("1", "[]"));
    expect(sh.run("x=1 y=2; echo $x$y").stdout).toBe("12\n");
    expect(sh.run('v="a  b"; echo $v; echo "$v"').stdout).toBe(lines("a b", "a  b"));
    expect(sh.run("n=1; n+=2; echo $n").stdout).toBe("12\n");
    expect(sh.run("echo $USER | (read u; echo $u); echo [$u]").stdout).toBe(lines("dev", "[]"));
  });

  it("runs if, for, while, until, groups, subshells and functions", () => {
    expect(out("if [ 1 -eq 1 ]; then echo yes; elif true; then echo no; else echo never; fi")).toBe("yes\n");
    expect(out("if false; then echo a; elif [ -f /etc/hostname ]; then echo b; fi")).toBe("b\n");
    expect(out("for f in a b c; do echo $f; done")).toBe(lines("a", "b", "c"));
    expect(out("for x in; do echo $x; done; echo done")).toBe("done\n");
    expect(out("i=0; while [ $i -lt 3 ]; do echo $i; i=$((i+1)); done")).toBe(lines("0", "1", "2"));
    expect(out("until false; do echo once; break; done")).toBe("once\n");
    expect(out("for i in 1 2 3 4; do [ $i = 2 ] && continue; [ $i = 4 ] && break; echo $i; done")).toBe(lines("1", "3"));
    expect(out("{ echo a; echo b; } | wc -l")).toBe("2\n");
    expect(out("(cd /tmp; pwd); pwd")).toBe(lines("/tmp", "/home/dev"));
    expect(out('f() { echo "in f: $1 $#"; return 3; }; f a b; echo $?')).toBe(lines("in f: a 2", "3"));
    expect(out('f() { local v=1; echo $v; }; f; echo "[$v]"')).toBe(lines("1", "[]"));
    expect(out("f() { return; }; false; f; echo $?")).toBe("1\n");
    expect(outcome(createShell().run("break"))).toEqual(["", "bash: break: only meaningful in a `for', `while', or `until' loop\n", 0]);
    expect(outcome(createShell().run("return"))).toEqual(["", "bash: return: can only `return' from a function or sourced script\n", 1]);
    expect(out("false; echo $?; ! true; echo $?")).toBe(lines("1", "1"));
    expect(out("x=5; ((x++)); echo $x; ((x > 3)) && echo big")).toBe(lines("6", "big"));
    expect(out("[[ abc == a* ]] && echo match; [[ -z '' ]] && echo empty; [[ 2 -lt 10 ]] && echo lt; [[ b > a ]] && echo gt")).toBe(lines("match", "empty", "lt", "gt"));
    expect(out('a="x y"; [[ $a == "x y" ]] && echo same')).toBe("same\n");
    const c = createShell().run("case x in x) echo x;; esac");
    expect([c.stdout, c.exit, c.chunks.find((k) => k.stream === "note")?.text]).toEqual(["", 1, "This practice shell's bash has no case … esac: if, elif and else do the same job here.\n"]);
  });

  it("expands $(( )), braces, ${…} forms, \"$@\" and $#", () => {
    expect(out("echo {a,b}x {01..03} {3..1} {1..10..3}")).toBe("ax bx 01 02 03 3 2 1 1 4 7 10\n");
    expect(out("echo file{1..3}.txt '{a,b}' {x}")).toBe("file1.txt file2.txt file3.txt {a,b} {x}\n");
    expect(out("echo $((7 / 2)) $((7 % 3)) $((2 ** 10)) $((010)) $((-5 / 2)) $(( 3 > 2 )) $(( x = 4, x * 2 ))")).toBe("3 1 1024 8 -2 1 8\n");
    const div = createShell().run("echo $((1/0)); echo after");
    expect(outcome(div)).toEqual(["", 'bash: 1/0: division by 0 (error token is "0")\n', 1]);
    expect(out("n=4; echo $((n * 2)) $(($n + 1))")).toBe("8 5\n");
    expect(out("echo ${NOPE:-default} ${#HOME} ${HOME%/*} ${HOME#*/} ${HOME##*/}")).toBe("default 9 /home home/dev dev\n");
    expect(out('f=report.tar.gz; echo ${f%.*} ${f%%.*} ${f#*.}')).toBe("report.tar report tar.gz\n");
    expect(out("echo ${X:=set}; echo $X; echo ${X:+alt} ${NOPE:+alt}.")).toBe(lines("set", "set", "alt ."));
    expect(out('set -- "a b" c; echo $#; for x in "$@"; do echo "[$x]"; done; for x in $@; do echo "<$x>"; done')).toBe(lines("2", "[a b]", "[c]", "<a>", "<b>", "<c>"));
    expect(out('set -- a b; echo "$*" "$1-$2"; shift; echo $1 $#')).toBe(lines("a b a-b", "b 1"));
    const bad = createShell().run("echo ${HOME^^}");
    expect([bad.stdout, bad.exit, bad.chunks.some((k) => k.stream === "note" && k.text.includes("${HOME^^}"))]).toEqual(["", 1, true]);
    expect(out("for f in /etc/host*; do echo \"$f\"; done")).toBe(lines("/etc/hostname", "/etc/hosts"));
  });

  it("reads stdin a line at a time", () => {
    expect(out("while IFS=, read -r id name rest; do echo \"$name\"; done < ~/shop/data/customers.csv | head -n 3")).toBe(lines("name", "Aarav Shah", "Diya Patel"));
    expect(out('echo "a b" | while read -r x y; do echo "$y-$x"; done')).toBe("b-a\n");
    expect(out('read -r a b <<< "one two three"; echo "[$a][$b]"')).toBe("[one][two three]\n");
    expect(out('IFS=, read -r a b c <<< "1,,3"; echo "[$a][$b][$c]"')).toBe("[1][][3]\n");
    expect(out("while read -r line; do echo \"> $line\"; done < /etc/hostname")).toBe("> shop-server\n");
    expect(out("cat <<EOF\nhome is $HOME\nEOF")).toBe("home is /home/dev\n");
    expect(out("cat <<'EOF'\nhome is $HOME\nEOF")).toBe("home is $HOME\n");
    const term = createShell().run("read x");
    expect([term.exit, term.chunks.some((c) => c.stream === "note")]).toEqual([1, true]);
  });

  it("stops at the first failure with set -e, except where bash doesn't (Review Focus 3)", () => {
    const run = (body: string) => createShell().run(`bash -c '${body}'`);
    expect(outcome(run("set -e; echo start; ls /nope; echo never"))).toEqual(["start\n", "ls: cannot access '/nope': No such file or directory\n", 2]);
    expect(outcome(run("set -e; if ls /nope 2>/dev/null; then :; fi; echo after-if"))).toEqual(["after-if\n", "", 0]);
    expect(outcome(run("set -e; ls /nope 2>/dev/null || echo handled; echo after-or"))).toEqual(["handled\nafter-or\n", "", 0]);
    expect(outcome(run("set -e; false && echo no; echo after-and"))).toEqual(["after-and\n", "", 0]);
    expect(outcome(run("set -e; ! true; echo after-bang"))).toEqual(["after-bang\n", "", 0]);
    expect(outcome(run("set -e; while false; do :; done; echo after-while"))).toEqual(["after-while\n", "", 0]);
    expect(outcome(run("set -e; f() { false; echo inside; }; f; echo never"))).toEqual(["", "", 1]);
    const prompt = createShell().run("set -e");
    expect(prompt.chunks.some((c) => c.stream === "note" && c.text.includes("set -e at the prompt"))).toBe(true);
  });

  it("traces with set -x", () => {
    expect(outcome(createShell().run("bash -c 'set -x; echo hi; x=$((1+2)); echo \"a b\"'"))).toEqual(["hi\na b\n", "+ echo hi\n+ x=3\n+ echo 'a b'\n", 0]);
  });

  it("fails a pipeline on its last command, or on any with pipefail", () => {
    expect(out("true | false; echo $?; false | true; echo $?")).toBe(lines("1", "0"));
    expect(out("set -o pipefail; false | true; echo $?")).toBe("1\n");
  });
});

describe("the interpreter after the final review", () => {
  const notes = (r: { chunks: { stream: string; text: string }[] }) => r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("");
  const bashC = (script: string) => outcome(createShell().run(`bash -c '${script}'`));

  it("splits on an IFS character that isn't a blank, as bash does, without hanging", () => {
    expect(out('IFS=,; x="a,b"; echo $x')).toBe("a b\n");
    expect(out('IFS=,; x="a,,b"; for w in $x; do echo "[$w]"; done')).toBe(lines("[a]", "[]", "[b]"));
    expect(out('IFS=,; x="a,b,"; for w in $x; do echo "[$w]"; done')).toBe(lines("[a]", "[b]"));
    expect(out('IFS=,; x=",a"; for w in $x; do echo "[$w]"; done')).toBe(lines("[]", "[a]"));
    expect(out('IFS=", "; x=" a,, b "; for w in $x; do echo "[$w]"; done')).toBe(lines("[a]", "[]", "[b]"));
    expect(out('IFS=", "; x="a , b"; for w in $x; do echo "[$w]"; done')).toBe(lines("[a]", "[b]"));
    const sh = createShell();
    const path = sh.run("echo $PATH").stdout.trim();
    expect(sh.run("IFS=:; for d in $PATH; do echo $d; done").stdout).toBe(lines(...path.split(":")));
    expect(sh.run("echo $PATH").stdout).toBe(`${path.split(":").join(" ")}\n`);
  });

  it("keeps going after a loop, group or if that only failed inside an && test, as set -e does in bash", () => {
    expect(bashC("set -e; for f in a; do [ $f = b ] && echo b; done; echo end")).toEqual(["end\n", "", 0]);
    expect(bashC("set -e; { false && true; }; echo end")).toEqual(["end\n", "", 0]);
    expect(bashC("set -e; if true; then false && true; fi; echo end")).toEqual(["end\n", "", 0]);
    expect(bashC("set -e; f() { false && true; }; f; echo end")).toEqual(["", "", 1]);
    expect(bashC("set -e; (false && true); echo end")).toEqual(["", "", 1]);
    expect(bashC("set -e; for f in a; do false; done; echo end")).toEqual(["", "", 1]);
  });

  it("doesn't carry set -e into $( ), as bash doesn't", () => {
    expect(bashC('set -e; x=$(false; echo y); echo "[$x]"')).toEqual(["[y]\n", "", 0]);
    expect(bashC('set -e; x=$(false); echo "[$x]"')).toEqual(["", "", 1]);
  });

  it("stops a line that runs away, as Ctrl+C would, and the next line runs as usual", () => {
    const sh = createShell();
    const r = sh.run("while true; do date; sleep 1; done");
    expect(r.exit).toBe(130);
    expect(notes(r)).toBe("This was still running after 10,000 commands, so the practice terminal stopped it, as Ctrl+C would. On a real server it would keep going until you pressed Ctrl+C.\n");
    expect(r.stdout.split("\n").length).toBeLessThan(5000);
    expect(sh.run("echo next").stdout).toBe("next\n");
    expect(sh.run("f() { f; f; }; f").exit).toBe(130);
    expect(sh.run("while :; do while :; do :; done; done").exit).toBe(130);
    sh.run("printf 'while :; do :; done\\necho after\\n' > ~/loop.sh");
    const script = sh.run("bash ~/loop.sh; echo next");
    expect([script.stdout, script.exit]).toEqual(["", 130]);
  });

  it("reports a command that grows too large instead of crashing the page", () => {
    const sh = createShell();
    let r: ReturnType<typeof sh.run> | undefined;
    expect(() => (r = sh.run("printf '%999999999d' 1"))).not.toThrow();
    expect(r!.exit).toBe(1);
    expect(notes(r!)).toBe("The practice terminal couldn't finish this: it grew too large to hold.\n");
    expect(sh.run("echo ok").stdout).toBe("ok\n");
  });

  it("gives trap, eval and exec a note instead of command not found", () => {
    const sh = createShell();
    for (const [line, note] of [
      ["trap 'echo bye' EXIT", /has no trap/],
      ["eval echo hi", /has no eval/],
      ["exec ls", /has no exec/],
    ] as const) {
      const r = sh.run(line);
      expect(r.stderr).toBe("");
      expect(notes(r)).toMatch(note);
    }
    expect(sh.run("type trap eval exec").stdout).toBe(lines("trap is a shell builtin", "eval is a shell builtin", "exec is a shell builtin"));
  });

  it("runs C-style for loops", () => {
    expect(out("for ((i=0; i<3; i++)); do echo $i; done")).toBe(lines("0", "1", "2"));
    expect(out("for ((i=0;i<2;i++)) do echo x$i; done")).toBe(lines("x0", "x1"));
    expect(out("for (( ; ; )); do echo once; break; done")).toBe("once\n");
    expect(out('for ((i=0;i<2;i++)); do :; done; echo "i=$i"')).toBe("i=2\n");
    const sh = createShell();
    expect(sh.run("for ((i=5; i>3; i--))").waiting).toBe("more");
    sh.run("do echo $i");
    expect(sh.run("done").stdout).toBe(lines("5", "4"));
  });
});
