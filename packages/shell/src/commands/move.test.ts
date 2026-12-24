import { describe, expect, it } from "vitest";
import { createShell, NOW } from "../shell";

const notes = (r: { chunks: { stream: string; text: string }[] }) => r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("");
const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];

describe("cp", () => {
  it("copies a file to a new name, over a file, or into a folder, and says each with -v", () => {
    const sh = createShell();
    const csv = sh.fs.lstat("/home/dev/shop/data/orders.csv")!.content;
    expect(outcome(sh.run("cp shop/data/orders.csv orders-backup.csv"))).toEqual(["", "", 0]);
    expect(sh.fs.lstat("/home/dev/orders-backup.csv")).toMatchObject({ content: csv, mode: 0o644, uid: 1000, mtime: NOW });
    expect(outcome(sh.run("cp -v shop/README.md shop/scripts"))).toEqual(["'shop/README.md' -> 'shop/scripts/README.md'\n", "", 0]);
    sh.run("cp shop/README.md orders-backup.csv");
    expect(sh.fs.lstat("/home/dev/orders-backup.csv")!.content).toBe(sh.fs.lstat("/home/dev/shop/README.md")!.content);
    expect(outcome(sh.run("cp shop/README.md shop/.env /tmp"))).toEqual(["", "", 0]);
    expect(sh.fs.lstat("/tmp/.env")?.kind).toBe("file");
  });

  it("copies a folder only with -r, into a new name or inside a folder that exists", () => {
    const sh = createShell();
    expect(outcome(sh.run("cp shop/data data-copy"))).toEqual(["", "cp: -r not specified; omitting directory 'shop/data'\n", 1]);
    expect(sh.fs.lstat("/home/dev/data-copy")).toBeUndefined();
    expect(outcome(sh.run("cp -r shop/data data-copy"))).toEqual(["", "", 0]);
    expect(sh.run("ls data-copy").stdout).toBe("customers.csv  orders.csv  products.csv\n");
    expect(sh.run("cp -rv shop/scripts data-copy").stdout).toBe("'shop/scripts' -> 'data-copy/scripts'\n'shop/scripts/backup.sh' -> 'data-copy/scripts/backup.sh'\n");
    expect(sh.fs.lstat("/home/dev/data-copy")?.mode).toBe(0o755);
  });

  it("refuses to copy a folder into itself, and changes nothing (Review Focus 1)", () => {
    const sh = createShell();
    expect(outcome(sh.run("cp -r shop shop/x"))).toEqual(["", "cp: cannot copy a directory, 'shop', into itself, 'shop/x'\n", 1]);
    expect(sh.run("cp -r shop shop").stderr).toBe("cp: cannot copy a directory, 'shop', into itself, 'shop/shop'\n");
    expect(sh.run("ls shop").stdout).toBe("README.md  data  scripts\n");
  });

  it("refuses to copy / anywhere, since everything is inside it (final review)", () => {
    const sh = createShell();
    expect(outcome(sh.run("cp -r / /tmp/r"))).toEqual(["", "cp: cannot copy a directory, '/', into itself, '/tmp/r'\n", 1]);
    expect(sh.fs.lstat("/tmp/r")).toBeUndefined();
    expect(sh.run("cd / && cp -r . ~/x").stderr).toBe("cp: cannot copy a directory, '.', into itself, '/home/dev/x'\n");
    expect(sh.fs.lstat("/home/dev/x")).toBeUndefined();
  });

  it("names each failure as GNU does", () => {
    const sh = createShell();
    expect(outcome(sh.run("cp"))).toEqual(["", "cp: missing file operand\nTry 'cp --help' for more information.\n", 1]);
    expect(sh.run("cp shop/README.md").stderr).toBe("cp: missing destination file operand after 'shop/README.md'\nTry 'cp --help' for more information.\n");
    expect(sh.run("cp nope x").stderr).toBe("cp: cannot stat 'nope': No such file or directory\n");
    expect(sh.run("cp shop/README.md shop/").stderr).toBe("cp: 'shop/README.md' and 'shop/README.md' are the same file\n");
    expect(sh.run("cp shop/README.md shop/.env nope").stderr).toBe("cp: target 'nope': No such file or directory\n");
    expect(sh.run("cp shop/README.md shop/.env shop/README.md").stderr).toBe("cp: target 'shop/README.md': Not a directory\n");
    const unreadable = sh.run("cp /etc/shadow .");
    expect(unreadable.stderr).toBe("cp: cannot open '/etc/shadow' for reading: Permission denied\n");
    expect(notes(unreadable)).toBe("/etc/shadow is -rw-r----- root shadow: reading it needs root or group shadow, and you are dev.\n");
    const denied = sh.run("cp shop/README.md /etc/");
    expect(denied.stderr).toBe("cp: cannot create regular file '/etc/README.md': Permission denied\n");
    expect(notes(denied)).toBe("/etc is drwxr-xr-x root root: adding files to it needs root, and you are dev.\n");
  });
});

describe("mv", () => {
  it("renames, or moves into a folder, keeping the file's time", () => {
    const sh = createShell();
    expect(outcome(sh.run("mv shop/README.md shop/ABOUT.md"))).toEqual(["", "", 0]);
    expect(sh.fs.lstat("/home/dev/shop/ABOUT.md")?.mtime).toBe(Date.UTC(2026, 9, 20, 9, 30) / 1000);
    expect(outcome(sh.run("mv -v shop/ABOUT.md /tmp"))).toEqual(["renamed 'shop/ABOUT.md' -> '/tmp/ABOUT.md'\n", "", 0]);
    expect(sh.run("mv shop/data shop/exports && ls shop").stdout).toBe("exports  scripts\n");
    sh.run("touch a b && mkdir box");
    expect(outcome(sh.run("mv a b box"))).toEqual(["", "", 0]);
    expect(sh.run("ls box").stdout).toBe("a  b\n");
  });

  it("refuses to move a folder into itself (Review Focus 1)", () => {
    const sh = createShell();
    expect(outcome(sh.run("mv shop shop/data"))).toEqual(["", "mv: cannot move 'shop' to a subdirectory of itself, 'shop/data/shop'\n", 1]);
    expect(sh.run("mv shop shop").stderr).toBe("mv: cannot move 'shop' to a subdirectory of itself, 'shop/shop'\n");
    expect(sh.run("ls shop").stdout).toBe("README.md  data  scripts\n");
  });

  it("names each failure as GNU does", () => {
    const sh = createShell();
    expect(sh.run("mv").stderr).toBe("mv: missing file operand\nTry 'mv --help' for more information.\n");
    expect(sh.run("mv shop").stderr).toBe("mv: missing destination file operand after 'shop'\nTry 'mv --help' for more information.\n");
    expect(sh.run("mv nope x").stderr).toBe("mv: cannot stat 'nope': No such file or directory\n");
    expect(sh.run("mv shop/README.md shop/README.md").stderr).toBe("mv: 'shop/README.md' and 'shop/README.md' are the same file\n");
    const denied = sh.run("mv shop/README.md /etc/");
    expect(outcome(denied)).toEqual(["", "mv: cannot move 'shop/README.md' to '/etc/README.md': Permission denied\n", 1]);
    expect(notes(denied)).toBe("/etc is drwxr-xr-x root root: adding files to it needs root, and you are dev.\n");
    expect(sh.run("mv /etc/hostname .").stderr).toBe("mv: cannot move '/etc/hostname' to './hostname': Permission denied\n");
    expect(sh.run("mv shop/README.md nope/").stderr).toBe("mv: cannot move 'shop/README.md' to 'nope/': Not a directory\n");
  });
});

describe("rm", () => {
  it("removes files, and folders only with -r, saying each with -v", () => {
    const sh = createShell();
    expect(outcome(sh.run("rm shop/README.md"))).toEqual(["", "", 0]);
    expect(sh.fs.lstat("/home/dev/shop/README.md")).toBeUndefined();
    expect(outcome(sh.run("rm shop/scripts"))).toEqual(["", "rm: cannot remove 'shop/scripts': Is a directory\n", 1]);
    expect(outcome(sh.run("rm -rv shop/scripts"))).toEqual(["removed 'shop/scripts/backup.sh'\nremoved directory 'shop/scripts'\n", "", 0]);
    sh.run("mkdir empty");
    expect(outcome(sh.run("rm -d empty"))).toEqual(["", "", 0]);
    expect(outcome(sh.run("rm -v shop/.env"))).toEqual(["removed 'shop/.env'\n", "", 0]);
  });

  it("is quiet about missing files only with -f", () => {
    const sh = createShell();
    expect(outcome(sh.run("rm nope"))).toEqual(["", "rm: cannot remove 'nope': No such file or directory\n", 1]);
    expect(outcome(sh.run("rm -f nope"))).toEqual(["", "", 0]);
    expect(outcome(sh.run("rm -f"))).toEqual(["", "", 0]);
    expect(outcome(sh.run("rm"))).toEqual(["", "rm: missing operand\nTry 'rm --help' for more information.\n", 1]);
  });

  it("refuses what dev may not remove, after asking about a file dev can't write to", () => {
    const sh = createShell();
    expect(outcome(sh.run("rm /etc/hostname"))).toEqual(["", "rm: remove write-protected regular file '/etc/hostname'? \n", 0]);
    const r = sh.run("rm -f /etc/hostname");
    expect(outcome(r)).toEqual(["", "rm: cannot remove '/etc/hostname': Permission denied\n", 1]);
    expect(notes(r)).toBe("/etc is drwxr-xr-x root root: removing files from it needs root, and you are dev.\n");
  });

  it("removes what it may from a folder, reports what it can't, and keeps the folders above it (Review Focus 2)", () => {
    const sh = createShell();
    sh.run("mkdir -p /tmp/job/logs && touch /tmp/job/a /tmp/job/logs/b");
    const tmp = sh.fs.lstat("/tmp/job")!;
    tmp.children!.set("theirs", { kind: "file", mode: 0o644, uid: 0, gid: 0, mtime: NOW, content: "" });
    tmp.mode = 0o1777;
    tmp.uid = 0;
    const r = sh.run("rm -rf /tmp/job");
    expect(outcome(r)).toEqual(["", "rm: cannot remove '/tmp/job/theirs': Operation not permitted\n", 1]);
    expect(sh.run("ls -A /tmp/job").stdout).toBe("theirs\n");
  });

  it("refuses . and .. and /, as GNU's safety checks do (Review Focus 3)", () => {
    const sh = createShell();
    expect(outcome(sh.run("rm -r ."))).toEqual(["", "rm: refusing to remove '.' or '..' directory: skipping '.'\n", 1]);
    expect(sh.run("rm -rf shop/..").stderr).toBe("rm: refusing to remove '.' or '..' directory: skipping 'shop/..'\n");
    expect(outcome(sh.run("rm -rf /"))).toEqual(["", "rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe\n", 1]);
    expect(sh.run("rm .").stderr).toBe("rm: cannot remove '.': Is a directory\n");
    expect(sh.run("ls").stdout).toBe("shop\n");
  });

  it("asks before removing a file dev can't write to, and keeps it, since no one can answer", () => {
    const sh = createShell();
    sh.run("touch locked.txt");
    sh.fs.lstat("/home/dev/locked.txt")!.mode = 0o444;
    const r = sh.run("rm locked.txt");
    expect(outcome(r)).toEqual(["", "rm: remove write-protected regular empty file 'locked.txt'? \n", 0]);
    expect(notes(r)).toBe("rm asks before removing a file you can't write to. This practice shell can't answer it, so the file stays; rm -f removes it without asking.\n");
    expect(sh.fs.lstat("/home/dev/locked.txt")).toBeDefined();
    sh.run("mkdir box && mv locked.txt box");
    expect(sh.run("rm -r box").stderr).toBe("rm: remove write-protected regular empty file 'box/locked.txt'? \nrm: cannot remove 'box': Directory not empty\n");
    expect(outcome(sh.run("rm -rf box"))).toEqual(["", "", 0]);
  });

  it("asks once before going into a folder dev can't write to, and keeps it (final review)", () => {
    const sh = createShell();
    const r = sh.run("rm -r /etc");
    expect(outcome(r)).toEqual(["", "rm: descend into write-protected directory '/etc'? \n", 0]);
    expect(notes(r)).toBe("rm asks before going into a folder you can't write to. This practice shell can't answer it, so the folder stays; rm -rf goes in without asking.\n");
    expect(sh.fs.lstat("/etc/hostname")).toBeDefined();
    sh.run("mkdir box");
    sh.fs.lstat("/home/dev/box")!.mode = 0o555;
    expect(outcome(sh.run("rm -r box"))).toEqual(["", "rm: remove write-protected directory 'box'? \n", 0]);
    expect(sh.fs.lstat("/home/dev/box")).toBeDefined();
    expect(outcome(sh.run("rm -rf box"))).toEqual(["", "", 0]);
    expect(sh.run("rm -rf /etc").stderr).toContain("rm: cannot remove '/etc/hostname': Permission denied\n");
  });

  it("are programs in /usr/bin", () => {
    expect(createShell().run("which cp mv rm").stdout).toBe("/usr/bin/cp\n/usr/bin/mv\n/usr/bin/rm\n");
  });
});
