import { describe, expect, it } from "vitest";
import { labelArgs, parseArgs, pathNote, type OptionSpec } from "./args";

const ctx = { cwd: "/home/dev", home: "/home/dev" };
const ls: OptionSpec = {
  flags: { l: "long format: mode, owner, size and date", a: "all: include hidden names" },
  long: { all: "a" },
  operand: { label: "folder", note: pathNote },
};
const head: OptionSpec = { flags: { q: "never print headers" }, values: { n: "how many lines" }, number: "n", long: { lines: "n" }, operand: { label: "file", note: pathNote } };
const echo: OptionSpec = { flags: { n: "no newline at the end" }, permute: false, literalUnknown: true, operand: { label: "text" } };

describe("parseArgs", () => {
  it("reads combined letters, long names, and options after operands", () => {
    expect(parseArgs("ls", ls, ["-la", "/var"])).toEqual({ ok: true, flags: new Set(["l", "a"]), operands: ["/var"], values: new Map() });
    expect(parseArgs("ls", ls, ["--all"])).toEqual({ ok: true, flags: new Set(["a"]), operands: [], values: new Map() });
    expect(parseArgs("ls", ls, ["/var", "-l"])).toEqual({ ok: true, flags: new Set(["l"]), operands: ["/var"], values: new Map() });
    expect(parseArgs("ls", ls, ["--", "-a", "-"])).toEqual({ ok: true, flags: new Set(), operands: ["-a", "-"], values: new Map() });
  });

  it("refuses unknown options in GNU's words", () => {
    expect(parseArgs("ls", ls, ["-z"])).toEqual({ ok: false, message: "ls: invalid option -- 'z'" });
    expect(parseArgs("ls", ls, ["--colour"])).toEqual({ ok: false, message: "ls: unrecognized option '--colour'" });
  });

  it("reads an option's value every way GNU takes it (Review Focus 5)", () => {
    for (const words of [["-n", "3"], ["-n3"], ["-3"], ["--lines=3"], ["--lines", "3"], ["-qn", "3"]]) {
      const r = parseArgs("head", head, [...words, "f"]);
      expect(r.ok && [r.values.get("n"), r.operands], words.join(" ")).toEqual(["3", ["f"]]);
    }
    const negative = parseArgs("head", head, ["-n", "-2", "f"]);
    expect(negative.ok && [negative.values.get("n"), negative.operands]).toEqual(["-2", ["f"]]);
    const last = parseArgs("head", head, ["-2", "-n", "5"]);
    expect(last.ok && last.values.get("n")).toBe("5");
    expect(parseArgs("head", head, ["-n"])).toEqual({ ok: false, message: "head: option requires an argument -- 'n'" });
    expect(parseArgs("head", head, ["--lines"])).toEqual({ ok: false, message: "head: option '--lines' requires an argument" });
  });

  it("lets a builtin like echo stop at its first operand and keep unknown options as text", () => {
    expect(parseArgs("echo", echo, ["-n", "hi", "-n"])).toEqual({ ok: true, flags: new Set(["n"]), operands: ["hi", "-n"], values: new Map() });
    expect(parseArgs("echo", echo, ["-z", "x"])).toEqual({ ok: true, flags: new Set(), operands: ["-z", "x"], values: new Map() });
  });
});

describe("labelArgs", () => {
  it("labels each word with what it does here", () => {
    expect(labelArgs("ls", "lists a folder's contents", ls, ["-la", "/var"], ctx)).toEqual([
      { text: "ls", role: "command", label: "command", note: "lists a folder's contents" },
      { text: "-la", role: "option", label: "options", note: "-l long format: mode, owner, size and date; -a all: include hidden names" },
      { text: "/var", role: "operand", label: "folder", note: "an absolute path: it starts at /" },
    ]);
  });

  it("says when a letter isn't an option, and explains a long name and --", () => {
    const parts = labelArgs("ls", "lists", ls, ["-lz", "--all", "--"], ctx);
    expect(parts.slice(1).map((p) => p.note)).toEqual([
      "-l long format: mode, owner, size and date; -z not an option of ls",
      "--all: the same as -a, all: include hidden names",
      "end of options: what follows is a name, even if it starts with -",
    ]);
  });

  it("labels an option's value, joined or apart", () => {
    const apart = labelArgs("head", "prints the first lines", head, ["-n", "3", "f"], ctx).slice(1);
    expect(apart.map((p) => [p.text, p.label, p.note])).toEqual([
      ["-n", "option", "-n how many lines"],
      ["3", "value", "how many lines, for -n"],
      ["f", "file", "a relative path: it starts in /home/dev"],
    ]);
    expect(["-n3", "-3", "--lines=3"].map((w) => labelArgs("head", "", head, [w], ctx)[1]!.note)).toEqual(["-n how many lines: 3", "-3: the same as -n 3, how many lines", "--lines=3: the same as -n 3, how many lines"]);
  });

  it("explains paths", () => {
    expect(["/", "~", "~/shop", "..", ".", "/etc/hostname", "shop/data"].map((w) => pathNote(w, ctx))).toEqual([
      "the root: the top of the tree",
      "your home folder, /home/dev",
      "a path from your home folder: /home/dev/shop",
      "the folder above this one",
      "this folder",
      "an absolute path: it starts at /",
      "a relative path: it starts in /home/dev",
    ]);
  });
});
