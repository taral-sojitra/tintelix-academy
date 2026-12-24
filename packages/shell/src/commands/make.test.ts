import { describe, expect, it } from "vitest";
import { modeString } from "../fs";
import { createShell, NOW } from "../shell";

const notes = (r: { chunks: { stream: string; text: string }[] }) => r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("");
const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];

describe("mkdir", () => {
  it("makes folders with the umask, and says nothing unless asked", () => {
    const sh = createShell();
    expect(outcome(sh.run("mkdir ~/shop/reports"))).toEqual(["", "", 0]);
    expect(modeString(sh.fs.lstat("/home/dev/shop/reports")!)).toBe("drwxrwxr-x");
    expect(outcome(sh.run("mkdir -v d e"))).toEqual(["mkdir: created directory 'd'\nmkdir: created directory 'e'\n", "", 0]);
    expect(sh.fs.lstat("/home/dev/e")?.kind).toBe("dir");
  });

  it("refuses a folder that exists, a missing parent, a file in the way and a folder it can't add to", () => {
    const sh = createShell();
    expect(outcome(sh.run("mkdir ~/shop"))).toEqual(["", "mkdir: cannot create directory ‘/home/dev/shop’: File exists\n", 1]);
    expect(sh.run("mkdir a/b/c").stderr).toBe("mkdir: cannot create directory ‘a/b/c’: No such file or directory\n");
    expect(sh.run("mkdir shop/README.md/x").stderr).toBe("mkdir: cannot create directory ‘shop/README.md/x’: Not a directory\n");
    const denied = sh.run("mkdir /opt/shop");
    expect(outcome(denied)).toEqual(["", "mkdir: cannot create directory ‘/opt/shop’: Permission denied\n", 1]);
    expect(notes(denied)).toBe("/opt is drwxr-xr-x root root: adding files to it needs root, and you are dev.\n");
    expect(sh.run("mkdir ''").stderr).toBe("mkdir: cannot create directory ‘’: No such file or directory\n");
    expect(outcome(sh.run("mkdir"))).toEqual(["", "mkdir: missing operand\nTry 'mkdir --help' for more information.\n", 1]);
  });

  it("makes the folders above with -p, saying each with -v, and is safe to repeat", () => {
    const sh = createShell();
    expect(outcome(sh.run("mkdir -p a/b/c"))).toEqual(["", "", 0]);
    expect(outcome(sh.run("mkdir -p a/b/c"))).toEqual(["", "", 0]);
    expect(sh.fs.lstat("/home/dev/a/b/c")?.kind).toBe("dir");
    expect(sh.run("mkdir -pv f/g").stdout).toBe("mkdir: created directory 'f'\nmkdir: created directory 'f/g'\n");
    expect(sh.run("mkdir -pv a/../h").stdout).toBe("mkdir: created directory 'a/../h'\n");
    expect(sh.run("mkdir -p shop/README.md/x").stderr).toBe("mkdir: cannot create directory ‘shop/README.md’: Not a directory\n");
    expect(sh.run("mkdir -p shop/README.md").stderr).toBe("mkdir: cannot create directory ‘shop/README.md’: File exists\n");
  });
});

describe("rmdir", () => {
  it("removes empty folders only", () => {
    const sh = createShell();
    sh.run("mkdir -p f/g");
    expect(outcome(sh.run("rmdir ~/shop"))).toEqual(["", "rmdir: failed to remove '/home/dev/shop': Directory not empty\n", 1]);
    expect(sh.run("rmdir nope").stderr).toBe("rmdir: failed to remove 'nope': No such file or directory\n");
    expect(sh.run("rmdir shop/README.md").stderr).toBe("rmdir: failed to remove 'shop/README.md': Not a directory\n");
    expect(outcome(sh.run("rmdir f/g"))).toEqual(["", "", 0]);
    expect(sh.fs.lstat("/home/dev/f/g")).toBeUndefined();
    expect(outcome(sh.run("rmdir"))).toEqual(["", "rmdir: missing operand\nTry 'rmdir --help' for more information.\n", 1]);
  });

  it("removes the empty folders above with -p, and names the one it stops at", () => {
    const sh = createShell();
    sh.run("mkdir -p f/g/h");
    expect(outcome(sh.run("rmdir -p f/g/h"))).toEqual(["", "", 0]);
    expect(sh.fs.lstat("/home/dev/f")).toBeUndefined();
    sh.run("mkdir -p shop/x/y");
    expect(outcome(sh.run("rmdir -p shop/x/y"))).toEqual(["", "rmdir: failed to remove directory 'shop': Directory not empty\n", 1]);
    expect(sh.fs.lstat("/home/dev/shop/x")).toBeUndefined();
  });
});

describe("touch", () => {
  it("makes an empty file, or sets an existing one's time and leaves its contents", () => {
    const sh = createShell();
    expect(outcome(sh.run("touch notes.txt"))).toEqual(["", "", 0]);
    expect(sh.fs.lstat("/home/dev/notes.txt")).toMatchObject({ content: "", mode: 0o664, mtime: NOW });
    const before = sh.fs.lstat("/home/dev/shop/README.md")!.content;
    expect(outcome(sh.run("touch ~/shop/README.md"))).toEqual(["", "", 0]);
    expect(sh.fs.lstat("/home/dev/shop/README.md")).toMatchObject({ content: before, mtime: NOW });
    expect(outcome(sh.run("touch -c nope"))).toEqual(["", "", 0]);
    expect(sh.fs.lstat("/home/dev/nope")).toBeUndefined();
  });

  it("says why it can't touch, as GNU does", () => {
    const sh = createShell();
    const denied = sh.run("touch /opt/x");
    expect(outcome(denied)).toEqual(["", "touch: cannot touch '/opt/x': Permission denied\n", 1]);
    expect(notes(denied)).toBe("/opt is drwxr-xr-x root root: adding files to it needs root, and you are dev.\n");
    expect(sh.run("touch nope/x").stderr).toBe("touch: cannot touch 'nope/x': No such file or directory\n");
    expect(sh.run("touch /etc/hostname").stderr).toBe("touch: cannot touch '/etc/hostname': Permission denied\n");
    expect(sh.run("touch 'my notes'").exit).toBe(0);
    expect(sh.run("touch /opt/'my notes'").stderr).toBe("touch: cannot touch '/opt/my notes': Permission denied\n");
    expect(outcome(sh.run("touch"))).toEqual(["", "touch: missing file operand\nTry 'touch --help' for more information.\n", 1]);
  });

  it("are programs in /usr/bin, listed among the commands", () => {
    const sh = createShell();
    expect(sh.run("which mkdir rmdir touch").stdout).toBe("/usr/bin/mkdir\n/usr/bin/rmdir\n/usr/bin/touch\n");
    expect(notes(sh.run("htop"))).toContain(" mkdir ");
  });
});
