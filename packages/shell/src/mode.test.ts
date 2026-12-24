import { describe, expect, it } from "vitest";
import { adjustMode, compileMode, modeParts } from "./mode";

/** chmod's result for a mode word on a file (or folder) with `old`, under dev's umask 002, as GNU computes it. */
const chmod = (old: number, text: string, dir = false, umask = 0o002) => {
  const c = compileMode(text);
  return c ? adjustMode(old, dir, umask, c) : null;
};

describe("compileMode and adjustMode", () => {
  it("set numbers exactly, up to four digits of value", () => {
    expect([chmod(0o644, "755"), chmod(0o644, "0"), chmod(0o644, "1"), chmod(0o644, "4755"), chmod(0o644, "07777")]).toEqual([0o755, 0o000, 0o001, 0o4755, 0o7777]);
    expect(["999", "8", "755x", "077777", "", "u", ",", "u+x,"].map((m) => compileMode(m))).toEqual([null, null, null, null, null, null, null, null]);
  });

  it("change only what letters name, with u, g and o copying a class's bits", () => {
    expect(chmod(0o644, "u+x,g-w")).toBe(0o744);
    expect(chmod(0o600, "u=rw,go=")).toBe(0o600);
    expect(chmod(0o600, "g=u")).toBe(0o660);
    expect(chmod(0o644, "u=g")).toBe(0o444);
    expect(chmod(0o644, "g+u")).toBe(0o664);
    expect(chmod(0o644, "go=u-w")).toBe(0o644);
    expect(chmod(0o644, "a=")).toBe(0o000);
    expect(chmod(0o644, "u+")).toBe(0o644);
    expect(chmod(0o644, "=rwx,o-w")).toBe(0o775);
    expect(chmod(0o644, "u+s,g+s,+t")).toBe(0o7644);
  });

  it("follow the umask when no who is given (Review Focus 2)", () => {
    expect(chmod(0o444, "+w")).toBe(0o664);
    expect(chmod(0o666, "-w")).toBe(0o446);
    expect(chmod(0o644, "=x")).toBe(0o111);
    expect(chmod(0o700, "+w", false, 0o022)).toBe(0o700);
  });

  it("give x to folders, and to files that already have one, with X", () => {
    expect([chmod(0o644, "a+X"), chmod(0o744, "a+X"), chmod(0o644, "a+X", true)]).toEqual([0o644, 0o755, 0o755]);
  });

  it("keep a folder's setuid and setgid through short numbers (Review Focus 3)", () => {
    expect(chmod(0o2755, "755", true)).toBe(0o2755);
    expect(chmod(0o2755, "00755", true)).toBe(0o755);
    expect(chmod(0o2755, "755", false)).toBe(0o755);
    expect(chmod(0o755, "2755", true)).toBe(0o2755);
  });
});

describe("modeParts", () => {
  const parts = (w: string) => modeParts(w).map((p) => [p.text, p.label, p.note]);

  it("labels a symbolic mode as who, operation and permissions", () => {
    expect(parts("go-r")).toEqual([
      ["go", "who", "the group and others"],
      ["-", "operation", "take away"],
      ["r", "permissions", "read"],
    ]);
    expect(parts("u=rwx,g=rx,o=").map((p) => p[0])).toEqual(["u", "=", "rwx", ",", "g", "=", "rx", ",", "o", "=", ""].filter(Boolean));
    expect(parts("+x")).toEqual([
      ["+", "operation", "add, for everyone the umask allows"],
      ["x", "permissions", "run"],
    ]);
  });

  it("labels a number digit by digit, as bits adding up", () => {
    expect(parts("755")).toEqual([
      ["7", "owner", "read, write and run: 4+2+1"],
      ["5", "group", "read and run: 4+1"],
      ["5", "others", "read and run: 4+1"],
    ]);
    expect(parts("4750")[0]).toEqual(["4", "special", "setuid: it runs as its owner"]);
    expect(parts("640")[2]).toEqual(["0", "others", "nothing: 0"]);
    expect(parts("u+q")).toEqual([["u+q", "mode", "not a mode chmod understands"]]);
  });
});
