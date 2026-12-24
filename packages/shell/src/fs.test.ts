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

describe("changing the tree", () => {
  const withTmp = () => {
    const fs = tiny();
    fs.add("/tmp", dir(0o1777));
    fs.add("/tmp/roots.txt", file("r\n", 0o666));
    fs.add("/home/dev/notes", dir(0o775, 1000, 1000));
    fs.add("/home/dev/notes/a.txt", file("a\n", 0o664, 1000, 1000));
    return fs;
  };
  const code = (r: { ok: boolean; error?: { code: string } }) => (r.ok ? "ok" : r.error!.code);

  it("makes a folder with the umask and the maker's ids, and touches the folder above", () => {
    const fs = withTmp();
    expect(fs.mkdir("/home/dev/reports", dev, T, 0o002).ok).toBe(true);
    const n = fs.lstat("/home/dev/reports")!;
    expect([n.kind, modeString(n), n.uid, n.gid, n.mtime]).toEqual(["dir", "drwxrwxr-x", 1000, 1000, T]);
    expect(fs.lstat("/home/dev")!.mtime).toBe(T);
    expect(fs.changes).toEqual([{ path: "/home/dev/reports", what: "created" }]);
  });

  it("refuses to make a folder that exists, under a missing or file parent, or where it may not add files", () => {
    const fs = withTmp();
    expect([fs.mkdir("/home/dev/notes", dev, T, 2), fs.mkdir("/home/dev/x/y", dev, T, 2), fs.mkdir("/home/dev/notes/a.txt/y", dev, T, 2)].map(code)).toEqual(["EEXIST", "ENOENT", "ENOTDIR"]);
    const r = fs.mkdir("/etc/shop", dev, T, 2);
    expect(!r.ok && [r.error.code, r.error.denial?.need]).toEqual(["EACCES", "create"]);
  });

  it("removes a file, or an empty folder when asked for one, and logs what went", () => {
    const fs = withTmp();
    const before = fs.lstat("/home/dev/notes/a.txt")!;
    expect(fs.remove("/home/dev/notes/a.txt", dev, T, { dir: false }).ok).toBe(true);
    expect(fs.lstat("/home/dev/notes/a.txt")).toBeUndefined();
    expect(fs.lstat("/home/dev/notes")!.mtime).toBe(T);
    expect(fs.remove("/home/dev/notes", dev, T, { dir: true }).ok).toBe(true);
    expect(fs.changes).toEqual([
      { path: "/home/dev/notes/a.txt", what: "removed", node: expect.objectContaining({ kind: "file", content: before.content, mode: 0o664 }) },
      { path: "/home/dev/notes", what: "removed", node: expect.objectContaining({ kind: "dir" }) },
    ]);
  });

  it("names each refusal to remove as the kernel does", () => {
    const fs = withTmp();
    expect([fs.remove("/home/dev/notes", dev, T, { dir: true }), fs.remove("/home/dev/notes", dev, T, { dir: false }), fs.remove("/home/dev/notes/a.txt", dev, T, { dir: true }), fs.remove("/home/dev/nope", dev, T, { dir: false })].map(code)).toEqual(["ENOTEMPTY", "EISDIR", "ENOTDIR", "ENOENT"]);
    const r = fs.remove("/etc/passwd", dev, T, { dir: false });
    expect(!r.ok && explainDenial(r.error.denial!, dev, accounts(fs))).toBe("/etc is drwxr-xr-x root root: removing files from it needs root, and you are dev.");
  });

  it("keeps others' files in a sticky folder, even though anyone may write to it", () => {
    const fs = withTmp();
    const r = fs.remove("/tmp/roots.txt", dev, T, { dir: false });
    expect(code(r)).toBe("EPERM");
    expect(!r.ok && explainDenial(r.error.denial!, dev, accounts(fs))).toBe("/tmp is drwxrwxrwt root root: the t (sticky bit) lets only a file's owner, the folder's owner or root remove it; this one belongs to root, and you are dev.");
    expect(fs.write("/tmp/mine.txt", "m\n", dev, T, { umask: 2 }).ok).toBe(true);
    expect(fs.remove("/tmp/mine.txt", dev, T, { dir: false }).ok).toBe(true);
    expect(fs.remove("/tmp/roots.txt", root, T, { dir: false }).ok).toBe(true);
  });

  it("moves an entry whole, keeping its owner, mode and time, but never into itself", () => {
    const fs = withTmp();
    const n = fs.lstat("/home/dev/notes/a.txt")!;
    expect(fs.rename("/home/dev/notes/a.txt", "/home/dev/b.txt", dev, T).ok).toBe(true);
    expect(fs.lstat("/home/dev/b.txt")).toMatchObject({ uid: 1000, mode: 0o664, mtime: T - 86400, content: "a\n" });
    expect(fs.lstat("/home/dev/notes/a.txt")).toBeUndefined();
    expect([fs.lstat("/home/dev/notes")!.mtime, fs.lstat("/home/dev")!.mtime]).toEqual([T, T]);
    expect(fs.changes).toEqual([
      { path: "/home/dev/notes/a.txt", what: "removed", node: expect.objectContaining({ content: n.content }) },
      { path: "/home/dev/b.txt", what: "created" },
    ]);
    expect(code(fs.rename("/home/dev/notes", "/home/dev/notes/inner", dev, T))).toBe("EINVAL");
    expect(code(fs.rename("/home/dev/nope", "/home/dev/x", dev, T))).toBe("ENOENT");
    const r = fs.rename("/home/dev/b.txt", "/etc/b.txt", dev, T);
    expect(!r.ok && [r.error.code, r.error.denial?.need, r.error.path]).toEqual(["EACCES", "create", "/etc/b.txt"]);
  });

  it("touches a file's time, creating it empty when asked, and needs ownership or write to touch another's", () => {
    const fs = withTmp();
    expect(fs.touch("/home/dev/notes/a.txt", dev, T, { umask: 2, create: true }).ok).toBe(true);
    expect(fs.lstat("/home/dev/notes/a.txt")).toMatchObject({ mtime: T, content: "a\n" });
    expect(fs.touch("/home/dev/new.txt", dev, T, { umask: 2, create: false }).ok).toBe(false);
    expect(fs.touch("/home/dev/new.txt", dev, T, { umask: 2, create: true }).ok).toBe(true);
    expect(fs.lstat("/home/dev/new.txt")).toMatchObject({ mode: 0o664, content: "" });
    expect(code(fs.touch("/etc/passwd", dev, T, { umask: 2, create: true }))).toBe("EACCES");
    expect(fs.changes.map((c) => c.what)).toEqual(["modified", "created"]);
  });

  it("copies a file with its mode under the umask and the copier's ids, and says which side failed", () => {
    const fs = withTmp();
    expect(fs.copyFile("/etc/passwd", "/home/dev/passwd", dev, T, 0o002).ok).toBe(true);
    expect(fs.lstat("/home/dev/passwd")).toMatchObject({ mode: 0o644, uid: 1000, gid: 1000, mtime: T, content: fs.lstat("/etc/passwd")!.content });
    const from = fs.copyFile("/etc/shadow", "/home/dev/s", dev, T, 2);
    expect(!from.ok && [from.error.code, from.side]).toEqual(["EACCES", "from"]);
    const to = fs.copyFile("/etc/passwd", "/etc/p2", dev, T, 2);
    expect(!to.ok && [to.error.code, to.side]).toEqual(["EACCES", "to"]);
  });
});

describe("changing modes and owners", () => {
  const setup = () => {
    const fs = tiny();
    fs.write("/etc/group", "root:x:0:\nadm:x:4:dev\nshadow:x:42:\nwww-data:x:33:\ndev:x:1000:\n", root, T, { umask: 0o022 });
    fs.add("/home/dev/run.sh", file("#!/bin/bash\n", 0o4755, 1000, 1000));
    fs.add("/home/dev/notes.txt", file("n\n", 0o644, 1000, 1000));
    return fs;
  };
  const devIn: Who = { uid: 1000, gids: [1000, 4] };
  const code = (r: { ok: boolean; error?: { code: string } }) => (r.ok ? "ok" : r.error!.code);

  it("lets only the owner or root change a mode, and keeps the time", () => {
    const fs = setup();
    expect(fs.chmod("/home/dev/notes.txt", devIn, 0o600).ok).toBe(true);
    expect(fs.lstat("/home/dev/notes.txt")).toMatchObject({ mode: 0o600, mtime: T - 86400 });
    expect(fs.changes.at(-1)).toEqual({ path: "/home/dev/notes.txt", what: "modified" });
    const r = fs.chmod("/etc/passwd", devIn, 0o666);
    expect(code(r)).toBe("EPERM");
    expect(!r.ok && explainDenial(r.error.denial!, devIn, accounts(fs))).toBe("/etc/passwd belongs to root: only its owner or root may change its permissions, and you are dev.");
    expect(fs.chmod("/etc/passwd", root, 0o600).ok).toBe(true);
  });

  it("drops setgid when a user sets it on a file whose group isn't theirs", () => {
    const fs = setup();
    fs.add("/home/dev/shared", dir(0o775, 1000, 42));
    fs.chmod("/home/dev/shared", devIn, 0o2775);
    expect(fs.lstat("/home/dev/shared")!.mode).toBe(0o775);
    fs.chmod("/home/dev/notes.txt", devIn, 0o2664);
    expect(fs.lstat("/home/dev/notes.txt")!.mode).toBe(0o2664);
  });

  it("lets only root give a file away, and an owner move it only into their own groups", () => {
    const fs = setup();
    const give = fs.chown("/home/dev/notes.txt", devIn, 33, null);
    expect(code(give)).toBe("EPERM");
    expect(!give.ok && explainDenial(give.error.denial!, devIn, accounts(fs))).toBe("Only root may give a file to another user, and you are dev; sudo chown runs it as root.");
    expect(fs.chown("/home/dev/notes.txt", devIn, null, 4).ok).toBe(true);
    expect(fs.lstat("/home/dev/notes.txt")!.gid).toBe(4);
    const other = fs.chown("/home/dev/notes.txt", devIn, null, 33);
    expect(!other.ok && explainDenial(other.error.denial!, devIn, accounts(fs))).toBe("You may move your own file only into a group you're in (dev, adm); www-data isn't one of them.");
    const notOwner = fs.chown("/etc/passwd", devIn, null, 4);
    expect(!notOwner.ok && explainDenial(notOwner.error.denial!, devIn, accounts(fs))).toBe("/etc/passwd belongs to root: only its owner or root may change its owner or group, and you are dev.");
    expect(fs.chown("/home/dev/notes.txt", root, 33, 33).ok).toBe(true);
    expect(fs.lstat("/home/dev/notes.txt")).toMatchObject({ uid: 33, gid: 33 });
  });

  it("clears setuid when a program changes hands, root included", () => {
    const fs = setup();
    expect(fs.chown("/home/dev/run.sh", root, 33, null).ok).toBe(true);
    expect(fs.lstat("/home/dev/run.sh")!.mode).toBe(0o755);
  });
});
