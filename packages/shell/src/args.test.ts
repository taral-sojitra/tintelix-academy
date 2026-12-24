import { describe, expect, it } from "vitest";
import { labelArgs, parseArgs, pathNote, type OptionSpec } from "./args";

const ctx = { cwd: "/home/dev", home: "/home/dev" };
const ls: OptionSpec = {
  flags: { l: "long format: mode, owner, size and date", a: "all: include hidden names" },
  long: { all: "a" },
  operand: { label: "folder", note: pathNote },
};
const echo: OptionSpec = { flags: { n: "no newline at the end" }, permute: false, literalUnknown: true, operand: { label: "text" } };

describe("parseArgs", () => {
  it("reads combined letters, long names, and options after operands", () => {
    expect(parseArgs("ls", ls, ["-la", "/var"])).toEqual({ ok: true, flags: new Set(["l", "a"]), operands: ["/var"] });
    expect(parseArgs("ls", ls, ["--all"])).toEqual({ ok: true, flags: new Set(["a"]), operands: [] });
    expect(parseArgs("ls", ls, ["/var", "-l"])).toEqual({ ok: true, flags: new Set(["l"]), operands: ["/var"] });
    expect(parseArgs("ls", ls, ["--", "-a", "-"])).toEqual({ ok: true, flags: new Set(), operands: ["-a", "-"] });
  });

  it("refuses unknown options in GNU's words", () => {
    expect(parseArgs("ls", ls, ["-z"])).toEqual({ ok: false, message: "ls: invalid option -- 'z'" });
    expect(parseArgs("ls", ls, ["--colour"])).toEqual({ ok: false, message: "ls: unrecognized option '--colour'" });
  });

  it("lets a builtin like echo stop at its first operand and keep unknown options as text", () => {
    expect(parseArgs("echo", echo, ["-n", "hi", "-n"])).toEqual({ ok: true, flags: new Set(["n"]), operands: ["hi", "-n"] });
    expect(parseArgs("echo", echo, ["-z", "x"])).toEqual({ ok: true, flags: new Set(), operands: ["-z", "x"] });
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
