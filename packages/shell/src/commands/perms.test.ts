import { describe, expect, it } from "vitest";
import { createShell, explainLine } from "../shell";

const notes = (r: { chunks: { stream: string; text: string }[] }) => r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("");
const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const mode = (sh: ReturnType<typeof createShell>, path: string) => sh.fs.lstat(path)!.mode;

describe("chmod", () => {
  it("sets a mode by number or letters, saying each change with -v and only changes with -c", () => {
    const sh = createShell();
    expect(outcome(sh.run("chmod 755 shop/scripts/backup.sh"))).toEqual(["", "", 0]);
    expect(mode(sh, "/home/dev/shop/scripts/backup.sh")).toBe(0o755);
    expect(sh.run("chmod -v 600 shop/.env").stdout).toBe("mode of 'shop/.env' changed from 0644 (rw-r--r--) to 0600 (rw-------)\n");
    expect(sh.run("chmod -v 600 shop/.env").stdout).toBe("mode of 'shop/.env' retained as 0600 (rw-------)\n");
    expect(sh.run("chmod -c 600 shop/.env").stdout).toBe("");
    expect(outcome(sh.run("chmod go-r shop/data/customers.csv"))).toEqual(["", "", 0]);
    expect(mode(sh, "/home/dev/shop/data/customers.csv")).toBe(0o600);
  });

  it("takes a mode that starts with a dash, as GNU's chmod does", () => {
    const sh = createShell();
    expect(outcome(sh.run("chmod -w shop/README.md"))).toEqual(["", "", 0]);
    expect(mode(sh, "/home/dev/shop/README.md")).toBe(0o444);
    sh.run("chmod -R -x shop/data");
    expect(mode(sh, "/home/dev/shop/data")).toBe(0o644);
  });

  it("warns when the umask kept a bit a who-less mode meant to change (Review Focus 2)", () => {
    const sh = createShell();
    sh.run("touch f && chmod 666 f");
    expect(outcome(sh.run("chmod -w f"))).toEqual(["", "chmod: f: new permissions are r--r--rw-, not r--r--r--\n", 1]);
    expect(mode(sh, "/home/dev/f")).toBe(0o446);
    expect(outcome(sh.run("chmod +w f"))).toEqual(["", "", 0]);
  });

  it("refuses a file dev doesn't own, with a note, and says what failed with -v", () => {
    const sh = createShell();
    const r = sh.run("chmod -v 666 /etc/hostname");
    expect(outcome(r)).toEqual(["failed to change mode of '/etc/hostname' from 0644 (rw-r--r--) to 0666 (rw-rw-rw-)\n", "chmod: changing permissions of '/etc/hostname': Operation not permitted\n", 1]);
    expect(notes(r)).toBe("/etc/hostname belongs to root: only its owner or root may change its permissions, and you are dev.\n");
    expect(outcome(sh.run("sudo chmod 600 /etc/hostname"))).toEqual(["", "", 0]);
    expect(mode(sh, "/etc/hostname")).toBe(0o600);
  });

  it("names the other failures as GNU does", () => {
    const sh = createShell();
    expect(sh.run("chmod 755 nope").stderr).toBe("chmod: cannot access 'nope': No such file or directory\n");
    expect(outcome(sh.run("chmod 999 shop"))).toEqual(["", "chmod: invalid mode: ‘999’\nTry 'chmod --help' for more information.\n", 1]);
    expect(sh.run("chmod").stderr).toBe("chmod: missing operand\nTry 'chmod --help' for more information.\n");
    expect(sh.run("chmod 755").stderr).toBe("chmod: missing operand after ‘755’\nTry 'chmod --help' for more information.\n");
  });

  it("changes a folder and everything in it with -R, the folder first", () => {
    const sh = createShell();
    expect(sh.run("chmod -Rv 700 shop/scripts").stdout).toBe("mode of 'shop/scripts' changed from 0755 (rwxr-xr-x) to 0700 (rwx------)\nmode of 'shop/scripts/backup.sh' changed from 0644 (rw-r--r--) to 0700 (rwx------)\n");
    sh.run("chmod -R go-rx shop/data");
    expect([mode(sh, "/home/dev/shop/data"), mode(sh, "/home/dev/shop/data/orders.csv")]).toEqual([0o700, 0o600]);
  });

  it("labels its mode in the breakdown: who, operation, permissions", () => {
    const sh = createShell();
    expect(explainLine(sh, "chmod go-r ~/shop/.env").map((p) => [p.text, p.label])).toEqual([
      ["chmod", "command"],
      ["go", "who"],
      ["-", "operation"],
      ["r", "permissions"],
      ["~/shop/.env", "file"],
    ]);
    expect(explainLine(sh, "chmod -w f").slice(1, 3).map((p) => p.label)).toEqual(["operation", "permissions"]);
    expect(explainLine(sh, "chmod 640 f").slice(1, 4).map((p) => p.text)).toEqual(["6", "4", "0"]);
    expect(createShell().run("which chmod").stdout).toBe("/usr/bin/chmod\n");
  });
});
