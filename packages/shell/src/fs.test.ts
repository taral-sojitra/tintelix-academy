import { describe, expect, it } from "vitest";
import { FileSystem, modeString, type Node, type Who } from "./fs";
import { accounts, explainDenial } from "./users";

const T = 1793527200;
const dir = (mode: number, uid = 0, gid = 0): Node => ({ kind: "dir", mode, uid, gid, mtime: T - 86400, children: new Map() });
const file = (content: string, mode = 0o644, uid = 0, gid = 0): Node => ({ kind: "file", mode, uid, gid, mtime: T - 86400, content });
const root: Who = { uid: 0, gids: [0] };
const dev: Who = { uid: 1000, gids: [1000] };

function tiny(): FileSystem {
  const fs = FileSystem.empty(T - 86400);
  fs.add("/etc", dir(0o755));
  fs.add("/etc/shadow", file("root:*:20000:0:99999:7:::\n", 0o640, 0, 42));
  fs.add("/etc/passwd", file("root:x:0:0:root:/root:/bin/bash\ndev:x:1000:1000:Dev:/home/dev:/bin/bash\n"));
  fs.add("/etc/group", file("root:x:0:\nshadow:x:42:\ndev:x:1000:\n"));
  fs.add("/root", dir(0o700));
  fs.add("/home", dir(0o755));
  fs.add("/home/dev", dir(0o750, 1000, 1000));
  fs.add("/usr", dir(0o755));
  fs.add("/usr/bin", dir(0o755));
  fs.add("/bin", { kind: "link", mode: 0o777, uid: 0, gid: 0, mtime: T - 86400, target: "usr/bin" });
  return fs;
}

describe("paths", () => {
  it("resolve like bash: dots, doubled and trailing slashes, and .. at the root", () => {
    const fs = tiny();
    expect(fs.normalize("/home/dev", "../..//var/./log/")).toBe("/var/log");
    expect(fs.normalize("/", "..")).toBe("/");
    expect(fs.normalize("/home/dev", "~")).toBe("/home/dev/~");
    expect(fs.normalize("/home/dev", "/")).toBe("/");
  });

  it("follow symlinks, unless asked not to", () => {
    const fs = tiny();
    const found = fs.lookup("/bin", dev);
    expect(found.ok && found.real).toBe("/usr/bin");
    const link = fs.lookup("/bin", dev, false);
    expect(link.ok && link.node.kind).toBe("link");
  });
});

describe("permission checks", () => {
  it("refuse a file the user can't read, and say why", () => {
    const fs = tiny();
    const r = fs.read("/etc/shadow", dev);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.code).toBe("EACCES");
    expect(explainDenial(r.error.denial!, dev, accounts(fs))).toBe("/etc/shadow is -rw-r----- root shadow: reading it needs root or group shadow, and you are dev.");
    expect(fs.read("/etc/shadow", root).ok).toBe(true);
  });

  it("refuse listing and entering a private folder", () => {
    const fs = tiny();
    const l = fs.list("/root", dev);
    expect(!l.ok && explainDenial(l.error.denial!, dev, accounts(fs))).toBe("/root is drwx------ root root: listing it needs root, and you are dev.");
    const x = fs.lookup("/root/x", dev);
    expect(!x.ok && [x.error.code, x.error.denial?.need]).toEqual(["EACCES", "search"]);
    expect(!x.ok && explainDenial(x.error.denial!, dev, accounts(fs))).toBe("/root is drwx------ root root: entering it needs root, and you are dev.");
  });

  it("create files with the writer's ids and the umask, and log the change", () => {
    const fs = tiny();
    expect(fs.write("/home/dev/note.txt", "hi\n", dev, T, { umask: 0o002 }).ok).toBe(true);
    const n = fs.lstat("/home/dev/note.txt")!;
    expect([n.mode, n.uid, n.gid, n.mtime, n.content]).toEqual([0o664, 1000, 1000, T, "hi\n"]);
    expect(fs.write("/home/dev/note.txt", "more\n", dev, T, { umask: 0o002, append: true }).ok).toBe(true);
    expect(fs.lstat("/home/dev/note.txt")!.content).toBe("hi\nmore\n");
    expect(fs.changes).toEqual([
      { path: "/home/dev/note.txt", what: "created" },
      { path: "/home/dev/note.txt", what: "modified" },
    ]);
    const w = fs.write("/etc/x", "x", dev, T, { umask: 0o002 });
    expect(!w.ok && [w.error.code, w.error.denial?.need]).toEqual(["EACCES", "create"]);
    expect(!w.ok && explainDenial(w.error.denial!, dev, accounts(fs))).toBe("/etc is drwxr-xr-x root root: adding files to it needs root, and you are dev.");
    expect(fs.lstat("/etc/x")).toBeUndefined();
  });

  it("name the other failures as the kernel does", () => {
    const fs = tiny();
    const codes = [fs.read("/etc", root), fs.read("/nope", dev), fs.read("/etc/shadow/x", root)].map((r) => (r.ok ? "ok" : r.error.code));
    expect(codes).toEqual(["EISDIR", "ENOENT", "ENOTDIR"]);
  });
});

describe("modes and accounts", () => {
  it("write modes as ls does, sticky bit included", () => {
    expect(modeString(dir(0o1777))).toBe("drwxrwxrwt");
    expect(modeString(file("", 0o640))).toBe("-rw-r-----");
    expect(modeString({ kind: "link", mode: 0o777, uid: 0, gid: 0, mtime: 0, target: "x" })).toBe("lrwxrwxrwx");
  });

  it("read users and groups from /etc/passwd and /etc/group", () => {
    const fs = tiny();
    fs.write("/etc/group", "root:x:0:\nshadow:x:42:dev\ndev:x:1000:\n", root, T, { umask: 0o022 });
    const acc = accounts(fs);
    expect(acc.who("dev")).toEqual({ uid: 1000, gids: [1000, 42] });
    expect([acc.name(1000), acc.group(42), acc.name(65534), acc.uid("root")]).toEqual(["dev", "shadow", "65534", 0]);
  });
});
