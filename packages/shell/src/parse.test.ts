import { describe, expect, it } from "vitest";
import { parseLine, type Word } from "./parse";

const ok = (line: string) => {
  const r = parseLine(line);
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
    expect(msg("ls &&")).toBe("bash: syntax error near unexpected token `newline'");
    expect(msg("ls |")).toBe("bash: syntax error near unexpected token `newline'");
    expect(msg("ls >")).toBe("bash: syntax error near unexpected token `newline'");
    expect(msg("ls > | x")).toBe("bash: syntax error near unexpected token `|'");
    expect(msg("ls;")).toBe("parsed");
    expect(msg("ls ;; pwd")).toBe("bash: syntax error near unexpected token `;;'");
  });
});
