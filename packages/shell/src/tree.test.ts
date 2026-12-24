import { describe, expect, it } from "vitest";
import { createShell } from "./shell";
import { treeView } from "./tree";

describe("treeView", () => {
  it("opens the way from / to the working folder, and shows its hidden files", () => {
    const sh = createShell();
    const rows = treeView(sh);
    expect(rows[0]).toMatchObject({ path: "/", name: "/", depth: 0, open: true });
    const home = rows.find((r) => r.path === "/home/dev")!;
    expect(home).toMatchObject({ depth: 2, open: true, here: true, mode: "drwxr-x---", owner: "dev", group: "dev" });
    expect(rows.find((r) => r.path === "/home/dev/.bashrc")).toMatchObject({ depth: 3, kind: "file" });
    expect(rows.find((r) => r.path === "/root")).toMatchObject({ open: false, locked: true });
    expect(rows.find((r) => r.path === "/etc")).toMatchObject({ open: false });
    expect(rows.find((r) => r.path === "/etc/hostname")).toBeUndefined();
    expect(rows.find((r) => r.path === "/bin")).toMatchObject({ kind: "link", target: "usr/bin" });
  });

  it("marks what the commands created or changed, and opens the folders above it", () => {
    const sh = createShell();
    sh.run("echo hi > /tmp/note.txt");
    const rows = treeView(sh, sh.fs.changes);
    expect(rows.find((r) => r.path === "/tmp")).toMatchObject({ open: true });
    expect(rows.find((r) => r.path === "/tmp/note.txt")).toMatchObject({ change: "new", size: 3, mode: "-rw-rw-r--" });
  });

  it("stops a long folder at 30 rows and counts the rest", () => {
    const sh = createShell();
    sh.run("cd /tmp");
    for (let i = 0; i < 35; i++) sh.run(`echo ${i} > f${String(i).padStart(2, "0")}`);
    const rows = treeView(sh);
    const inTmp = rows.filter((r) => r.path.startsWith("/tmp/"));
    expect(inTmp).toHaveLength(30);
    expect(rows.find((r) => r.path === "/tmp")!.more).toBe(5);
  });
});
