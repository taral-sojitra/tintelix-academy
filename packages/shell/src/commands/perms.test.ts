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

describe("chown and chgrp", () => {
  it("leave giving a file away to root, and say why", () => {
    const sh = createShell();
    const r = sh.run("chown www-data shop/README.md");
    expect(outcome(r)).toEqual(["", "chown: changing ownership of 'shop/README.md': Operation not permitted\n", 1]);
    expect(notes(r)).toBe("Only root may give a file to another user, and you are dev; sudo chown runs it as root.\n");
    expect(outcome(sh.run("sudo chown www-data:www-data shop/README.md"))).toEqual(["", "", 0]);
    expect(sh.run("ls -l shop/README.md").stdout).toBe("-rw-r--r-- 1 www-data www-data 213 Oct 20 09:30 shop/README.md\n");
  });

  it("let an owner move a file into one of their groups, and no other (Review Focus 4)", () => {
    const sh = createShell();
    expect(outcome(sh.run("chgrp adm shop/data/orders.csv"))).toEqual(["", "", 0]);
    expect(outcome(sh.run("chown :adm shop/data/customers.csv"))).toEqual(["", "", 0]);
    expect([sh.fs.lstat("/home/dev/shop/data/orders.csv")!.gid, sh.fs.lstat("/home/dev/shop/data/customers.csv")!.gid]).toEqual([4, 4]);
    const other = sh.run("chgrp www-data shop/README.md");
    expect(outcome(other)).toEqual(["", "chgrp: changing group of 'shop/README.md': Operation not permitted\n", 1]);
    expect(notes(other)).toBe("You may move your own file only into a group you're in (dev, adm, sudo); www-data isn't one of them.\n");
    expect(notes(sh.run("chgrp adm /etc/hostname"))).toBe("/etc/hostname belongs to root: only its owner or root may change its owner or group, and you are dev.\n");
  });

  it("refuse unknown users and groups, and missing operands, as GNU does", () => {
    const sh = createShell();
    expect(outcome(sh.run("chown nosuch shop"))).toEqual(["", "chown: invalid user: ‘nosuch’\n", 1]);
    expect(sh.run("chown dev:nosuch shop").stderr).toBe("chown: invalid group: ‘dev:nosuch’\n");
    expect(sh.run("chgrp nosuch shop").stderr).toBe("chgrp: invalid group: ‘nosuch’\n");
    expect(sh.run("chown").stderr).toBe("chown: missing operand\nTry 'chown --help' for more information.\n");
    expect(sh.run("chgrp adm").stderr).toBe("chgrp: missing operand after ‘adm’\nTry 'chgrp --help' for more information.\n");
    expect(sh.run("chown dev nope").stderr).toBe("chown: cannot access 'nope': No such file or directory\n");
  });

  it("say each change with -v in GNU's shapes", () => {
    const sh = createShell();
    expect(sh.run("sudo chown -v www-data:www-data shop/README.md").stdout).toBe("changed ownership of 'shop/README.md' from dev:dev to www-data:www-data\n");
    expect(sh.run("sudo chown -v www-data shop/README.md").stdout).toBe("ownership of 'shop/README.md' retained as www-data\n");
    expect(sh.run("sudo chown -v :adm shop/README.md").stdout).toBe("changed ownership of 'shop/README.md' from www-data:www-data to :adm\n");
    expect(sh.run("sudo chown -v dev: shop/README.md").stdout).toBe("changed ownership of 'shop/README.md' from www-data:adm to dev:dev\n");
    expect(sh.run("sudo chown -v 33:4 shop/README.md").stdout).toBe("changed ownership of 'shop/README.md' from dev:dev to 33:4\n");
    expect(sh.run("chgrp -v adm shop/.env").stdout).toBe("changed group of 'shop/.env' from dev to adm\n");
    expect(sh.run("chgrp -v adm shop/.env").stdout).toBe("group of 'shop/.env' retained as adm\n");
    expect(sh.run("chgrp -c adm shop/.env").stdout).toBe("");
    expect(sh.run("chown -v www-data shop/.env").stdout).toBe("failed to change ownership of 'shop/.env' from dev to www-data\n");
  });

  it("change a folder's contents first with -R, and clear setuid as a program changes hands", () => {
    const sh = createShell();
    expect(sh.run("sudo chown -Rv www-data: shop/scripts").stdout).toBe("changed ownership of 'shop/scripts/backup.sh' from dev:dev to www-data:www-data\nchanged ownership of 'shop/scripts' from dev:dev to www-data:www-data\n");
    sh.run("sudo chmod 4755 shop/scripts/backup.sh");
    sh.run("sudo chown root shop/scripts/backup.sh");
    expect(mode(sh, "/home/dev/shop/scripts/backup.sh")).toBe(0o755);
  });

  it("label the owner and group in the breakdown", () => {
    const sh = createShell();
    expect(explainLine(sh, "chown www-data:adm f").map((p) => [p.text, p.label])).toEqual([
      ["chown", "command"],
      ["www-data", "owner"],
      [":", "then"],
      ["adm", "group"],
      ["f", "file"],
    ]);
    expect(explainLine(sh, "chgrp adm f")[1]).toMatchObject({ text: "adm", label: "group" });
    expect(sh.run("which chown chgrp").stdout).toBe("/usr/bin/chown\n/usr/bin/chgrp\n");
  });
});
