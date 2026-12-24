import { describe, expect, it } from "vitest";
import { parseLine, parseScript, type Command, type Item, type Simple, type Word } from "./parse";

type Flat = Omit<Item, "pipeline"> & { pipeline: Simple[] };
const simple = (c: Command | undefined): Simple => {
  if (c?.kind !== "simple") throw new Error(`not a simple command: ${c?.kind}`);
  return c;
};
const ok = (line: string): Flat[] => {
  const r = parseLine(line);
  if (!r.ok) throw new Error(r.message);
  return r.items.map((i) => ({ ...i, pipeline: i.pipeline.map(simple) }));
};
const parsed = (text: string) => {
  const r = parseScript(text);
  if (!r.ok) throw new Error(r.message);
  return r.items;
};
const texts = (w: Word) => w.parts.map((p) => (p.kind === "text" ? p.text : p.kind === "var" ? `$${p.name}` : "~"));

describe("parseLine", () => {
  it("splits a simple command into words", () => {
    const [item] = ok("ls -la /var/log");
    expect(item!.pipeline).toHaveLength(1);
    expect(item!.pipeline[0]!.words.map((w) => w.raw)).toEqual(["ls", "-la", "/var/log"]);
    expect([item!.pipeline[0]!.start, item!.pipeline[0]!.end]).toEqual([0, 15]);
  });

  it("keeps quoted text whole, and expands variables only outside single quotes", () => {
    const words = ok(`echo "a  b" 'c $HOME' $HOME "$USER!"`)[0]!.pipeline[0]!.words;
    expect(texts(words[1]!)).toEqual(["a  b"]);
    expect(words[2]!.parts).toEqual([{ kind: "text", text: "c $HOME", quoted: true }]);
    expect(words[3]!.parts).toEqual([{ kind: "var", name: "HOME", quoted: false }]);
    expect(words[4]!.parts).toEqual([
      { kind: "var", name: "USER", quoted: true },
      { kind: "text", text: "!", quoted: true },
    ]);
    expect(ok("echo ${HOME}/x $?")[0]!.pipeline[0]!.words.slice(1).map(texts)).toEqual([["$HOME", "/x"], ["$?"]]);
  });

  it("reads pipes, redirects and the operators between commands", () => {
    const items = ok("cat x | grep y > out 2>&1; pwd && ls || echo no");
    expect(items.map((i) => i.then)).toEqual([";", "&&", "||", undefined]);
    const [cat, grep] = items[0]!.pipeline;
    expect(cat!.words.map((w) => w.raw)).toEqual(["cat", "x"]);
    expect(grep!.words.map((w) => w.raw)).toEqual(["grep", "y"]);
    expect(grep!.redirects.map((r) => [r.op, r.target?.raw])).toEqual([
      [">", "out"],
      ["2>&1", undefined],
    ]);
    expect(ok("echo hi >> log 2> err < in")[0]!.pipeline[0]!.redirects.map((r) => r.op)).toEqual([">>", "2>", "<"]);
  });

  it("reads ~ at the start of a word, and backslash escapes", () => {
    expect(ok("cd ~/shop")[0]!.pipeline[0]!.words[1]!.parts).toEqual([{ kind: "tilde" }, { kind: "text", text: "/shop", quoted: false }]);
    expect(ok("echo a~b")[0]!.pipeline[0]!.words[1]!.parts).toEqual([{ kind: "text", text: "a~b", quoted: false }]);
    expect(texts(ok("echo a\\ b")[0]!.pipeline[0]!.words[1]!).join("")).toBe("a b");
  });

  it("gives nothing for a blank line or a comment", () => {
    expect(ok("   \t ")).toEqual([]);
    expect(ok("# note")).toEqual([]);
    expect(ok("ls # list")[0]!.pipeline[0]!.words.map((w) => w.raw)).toEqual(["ls"]);
  });

  it("refuses broken lines with bash's words (Review Focus 5)", () => {
    const msg = (line: string) => {
      const r = parseLine(line);
      return r.ok ? "parsed" : r.message;
    };
    expect(msg('echo "hi')).toBe("bash: unexpected EOF while looking for matching `\"'");
    expect(msg("echo 'hi")).toBe("bash: unexpected EOF while looking for matching `''");
    expect(msg("| ls")).toBe("bash: syntax error near unexpected token `|'");
    expect(msg("&& ls")).toBe("bash: syntax error near unexpected token `&&'");
    expect(msg("ls >")).toBe("bash: syntax error near unexpected token `newline'");
    expect(msg("ls > | x")).toBe("bash: syntax error near unexpected token `|'");
    expect(msg("ls;")).toBe("parsed");
    expect(msg("ls ;; pwd")).toBe("bash: syntax error near unexpected token `;;'");
  });

  it("reads if/elif/else, for, while, until, groups, subshells and functions into commands", () => {
    const c = parsed("if [ -f a ]; then echo a; elif true; then echo b; else echo c; fi > out")[0]!.pipeline[0]!;
    expect(c.kind).toBe("if");
    if (c.kind !== "if") return;
    expect(c.branches.map((b) => simple(b.body[0]!.pipeline[0]).words.map((w) => w.raw))).toEqual([["echo", "a"], ["echo", "b"]]);
    expect(simple(c.otherwise![0]!.pipeline[0]).words[1]!.raw).toBe("c");
    expect(c.redirects.map((r) => r.op)).toEqual([">"]);
    const loop = parsed("for f in a 'b c'; do\n  echo $f\ndone")[0]!.pipeline[0]!;
    expect(loop.kind === "for" && [loop.name, loop.words!.map((w) => w.raw), loop.body.length]).toEqual(["f", ["a", "'b c'"], 1]);
    const args = parsed("for a; do echo $a; done")[0]!.pipeline[0]!;
    expect(args.kind === "for" && args.words).toBeNull();
    expect(parsed("while read -r x; do echo $x; done < f")[0]!.pipeline[0]!.kind).toBe("while");
    expect(parsed("until false; do break; done")[0]!.pipeline[0]!.kind).toBe("until");
    expect(parsed("{ echo a; echo b; } | wc -l")[0]!.pipeline.map((x) => x.kind)).toEqual(["group", "simple"]);
    expect(parsed("(cd /tmp && ls)")[0]!.pipeline[0]!.kind).toBe("subshell");
    const f = parsed("greet() {\n  echo \"Hello, $1\"\n}\ngreet Ada")[0]!.pipeline[0]!;
    expect(f.kind === "function" && [f.name, f.body.kind]).toEqual(["greet", "group"]);
    expect(parsed("function greet { echo hi; }")[0]!.pipeline[0]!.kind).toBe("function");
    expect(parsed("((x++)); [[ $a == b* && -n $c ]]").map((i) => i.pipeline[0]!.kind)).toEqual(["arith", "test"]);
    const t = parsed("[[ $a < b || ( -z x ) ]]")[0]!.pipeline[0]!;
    expect(t.kind === "test" && t.words.map((w) => w.raw)).toEqual(["$a", "<", "b", "||", "(", "-z", "x", ")"]);
    expect(parsed("! grep -q x f")[0]!.bang).toBe(true);
    expect(parsed("case $1 in a) echo a;; esac")[0]!.pipeline[0]!.kind).toBe("unsupported");
  });

  it("reads assignments before a command and alone, NAME+=, and keeps a=b as a word after the command name", () => {
    const [s] = ok("X=1 Y+=two env a=b");
    expect(s!.pipeline[0]!.assigns.map((a) => [a.name, a.append, a.value.raw])).toEqual([
      ["X", false, "1"],
      ["Y", true, "two"],
    ]);
    expect(s!.pipeline[0]!.words.map((w) => w.raw)).toEqual(["env", "a=b"]);
    const alone = ok('GREETING="hello there"')[0]!.pipeline[0]!;
    expect([alone.words.length, alone.assigns[0]!.value.parts]).toEqual([0, [{ kind: "text", text: "hello there", quoted: true }]]);
    expect(ok("PATH=~/bin:$PATH")[0]!.pipeline[0]!.assigns[0]!.value.parts.map((p) => p.kind)).toEqual(["tilde", "text", "var"]);
    expect(ok("'X=1' echo")[0]!.pipeline[0]!.assigns).toEqual([]);
  });

  it("reads heredocs (quoted and not, <<- strips tabs) and here-strings", () => {
    const quoted = simple(parsed("cat > hi.sh <<'EOF'\n#!/bin/bash\necho \"Hello, $USER\"\nEOF\necho done")[0]!.pipeline[0]);
    const doc = quoted.redirects.find((r) => r.op === "<<")!;
    expect([doc.body, doc.bodyWord]).toEqual(['#!/bin/bash\necho "Hello, $USER"\n', undefined]);
    const items = parsed("cat <<EOF\nhome is $HOME\nEOF\necho done");
    expect(items).toHaveLength(2);
    const open = simple(items[0]!.pipeline[0]).redirects[0]!;
    expect(open.bodyWord!.parts.map((p) => p.kind)).toEqual(["text", "var", "text"]);
    expect(simple(parsed("cat <<-END\n\t\tindented\n\tEND")[0]!.pipeline[0]).redirects[0]!.body).toBe("indented\n");
    expect(simple(parsed('read -r a b <<< "one two"')[0]!.pipeline[0]).redirects.map((r) => [r.op, r.target!.raw])).toEqual([["<<<", '"one two"']]);
    expect(simple(parsed("echo oops >&2")[0]!.pipeline[0]).redirects.map((r) => r.op)).toEqual([">&2"]);
  });

  it("reads $(( )), ${#x} ${x:-y} ${x%.*} and positional parameters", () => {
    const parts = ok('echo $((count + 1)) ${#HOME} ${1:-world} "${f%.*}" $1 $# "$@" ${10} ${HOME^^}')[0]!.pipeline[0]!.words.slice(1).map((w) => w.parts[0]);
    expect(parts[0]).toEqual({ kind: "arith", expr: "count + 1", quoted: false });
    expect(parts[1]).toMatchObject({ kind: "param", name: "HOME", op: "len" });
    expect(parts[2]).toMatchObject({ kind: "param", name: "1", op: ":-", arg: { raw: "world" } });
    expect(parts[3]).toMatchObject({ kind: "param", name: "f", op: "%", arg: { raw: ".*" }, quoted: true });
    expect(parts.slice(4, 8)).toEqual([
      { kind: "var", name: "1", quoted: false },
      { kind: "var", name: "#", quoted: false },
      { kind: "var", name: "@", quoted: true },
      { kind: "var", name: "10", quoted: false },
    ]);
    expect(parts[8]).toMatchObject({ kind: "param", op: "unsupported", raw: "${HOME^^}" });
    expect(ok("echo $(echo `date`)")[0]!.pipeline[0]!.words[1]!.parts[0]).toEqual({ kind: "sub", line: "echo `date`", quoted: false });
  });

  it("reports input that needs more lines as incomplete", () => {
    for (const text of ["if true", "if true; then echo a", "for x in a", 'echo "a', "cat <<EOF", "cat <<EOF\nline", "echo a |", "a &&", "f() {", "echo a \\", "while true; do", "{ echo a }"]) {
      const r = parseScript(text);
      expect(r.ok ? "parsed" : [r.incomplete, r.message].join(" "), text).toMatch(/^true /);
    }
    const end = parseScript("if true; then\n  echo a\n", true);
    expect(end.ok ? "" : [end.incomplete, end.message, end.line]).toEqual([false, "syntax error: unexpected end of file", 3]);
    const quote = parseScript('echo "a\n', true);
    expect(quote.ok ? "" : quote.message).toBe("unexpected EOF while looking for matching `\"'");
    const heredoc = parseScript("cat <<EOF\nline\n", true);
    expect(heredoc.ok && heredoc.warnings).toEqual(["warning: here-document at line 1 delimited by end-of-file (wanted `EOF')"]);
  });

  it("names the unexpected token and its line as bash does", () => {
    const at = (text: string) => {
      const r = parseScript(text, true);
      return r.ok ? "parsed" : [r.message, r.line, r.text];
    };
    expect(at("echo a; fi")).toEqual(["syntax error near unexpected token `fi'", 1, "echo a; fi"]);
    expect(at("echo a\nfor x in 1 2\necho $x\ndone")).toEqual(["syntax error near unexpected token `echo'", 3, "echo $x"]);
    expect(at("if then fi")).toEqual(["syntax error near unexpected token `then'", 1, "if then fi"]);
    expect(at("for in; do done")).toEqual(["syntax error near unexpected token `done'", 1, "for in; do done"]);
    expect(at("echo a\nfi\necho b")).toEqual(["syntax error near unexpected token `fi'", 2, "fi"]);
    expect(at("(echo a) b")).toEqual(["syntax error near unexpected token `b'", 1, "(echo a) b"]);
    expect(at("ls >")).toEqual(["syntax error near unexpected token `newline'", 1, "ls >"]);
  });

});
