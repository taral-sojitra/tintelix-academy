import { describe, expect, it } from "vitest";
import { lsDate } from "../format";
import { createShell } from "../shell";

const ROOT_LS = "bin   dev  home  media  opt   root  sbin  sys  usr\nboot  etc  lib   mnt    proc  run   srv   tmp  var\n";
const outcomeOf = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const notes = (r: { chunks: { stream: string; text: string }[] }) => r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("");

describe("ls", () => {
  it("lays / out in GNU's columns in a terminal, and one name a line in a pipe", () => {
    expect(createShell().run("ls /").stdout).toBe(ROOT_LS);
    expect(createShell().run("ls / | cat").stdout.split("\n")).toHaveLength(19);
    expect(createShell().run("cd / && ls").stdout).toBe(ROOT_LS);
  });

  it("shows hidden names with -a or -A, and marks kinds with -F", () => {
    expect(createShell().run("ls -a ~/shop").stdout).toBe(".  ..  .env  README.md  data  scripts\n");
    expect(createShell().run("ls -A ~/shop").stdout).toBe(".env  README.md  data  scripts\n");
    expect(createShell().run("ls ~/shop").stdout).toBe("README.md  data  scripts\n");
    expect(createShell().run("ls -F ~/shop").stdout).toBe("README.md  data/  scripts/\n");
    expect(createShell().run("ls -F /usr/bin").stdout.split(/\s+/)).toContain("ls*");
  });

  it("prints the long format with total, aligned columns and GNU dates", () => {
    const sh = createShell();
    const env = sh.fs.lstat("/home/dev/shop/.env")!;
    const out = sh.run("ls -la ~/shop").stdout.split("\n");
    expect(out[0]).toBe("total 24");
    expect(out[1]).toBe(`drwxr-xr-x 4 dev dev 4096 ${lsDate(sh.fs.lstat("/home/dev/shop")!.mtime, sh.now)} .`);
    expect(out[3]).toBe(`-rw-r--r-- 1 dev dev ${String(sh.fs.size(env)).padStart(4)} Oct 28 14:05 .env`);
    expect(out.at(-2)).toMatch(/^drwxr-xr-x 2 dev dev 4096 Oct 28 14:12 scripts$/);
    expect(createShell().run("ls -lah ~/shop").stdout.split("\n")[0]).toBe("total 24K");
    expect(createShell().run("ls -lh /usr/bin").stdout).toContain(" 135K Apr  8  2024 ls\n");
  });

  it("shows links as links in the long format, and the sticky /tmp", () => {
    const lines = createShell().run("ls -l /").stdout.split("\n");
    expect(lines).toContain("lrwxrwxrwx 1 root root    7 Sep 15 08:00 bin -> usr/bin");
    expect(lines.find((l) => l.endsWith(" tmp"))).toMatch(/^drwxrwxrwt /);
    expect(createShell().run("ls -l /bin").stdout).toBe("lrwxrwxrwx 1 root root 7 Sep 15 08:00 /bin -> usr/bin\n");
    expect(createShell().run("ls /bin").stdout).toContain("whoami");
  });

  it("lists a folder itself with -d, and refuses what dev can't see", () => {
    expect(createShell().run("ls -ld /root").stdout).toBe("drwx------ 2 root root 4096 Sep 15 08:00 /root\n");
    const denied = createShell().run("ls /root");
    expect([denied.stderr, denied.exit]).toEqual(["ls: cannot open directory '/root': Permission denied\n", 2]);
    expect(notes(denied)).toBe("/root is drwx------ root root: listing it needs root, and you are dev.\n");
    const missing = createShell().run("ls /log");
    expect([missing.stderr, missing.exit]).toEqual(["ls: cannot access '/log': No such file or directory\n", 2]);
    expect(createShell().run("ls /root/.bashrc").stderr).toBe("ls: cannot access '/root/.bashrc': Permission denied\n");
    expect(createShell().run("ls -z").stderr).toBe("ls: invalid option -- 'z'\nTry 'ls --help' for more information.\n");
  });

  it("puts files first, then each folder under a header", () => {
    expect(createShell().run("ls /etc/hostname ~/shop /etc/cron.hourly").stdout).toBe("/etc/hostname\n\n/etc/cron.hourly:\n\n/home/dev/shop:\nREADME.md  data  scripts\n");
  });

  it("quotes awkward names in a terminal only, as GNU does (Review Focus 3)", () => {
    const sh = createShell();
    sh.run("mkdir /tmp/q && cd /tmp/q && echo hi > 'my file' && echo hi > notes.txt");
    expect(sh.run("ls").stdout).toBe("'my file'   notes.txt\n");
    expect(sh.run("ls | cat").stdout).toBe("my file\nnotes.txt\n");
    expect(sh.run("ls -1").stdout).toBe("'my file'\nnotes.txt\n");
    expect(sh.run("ls -l").stdout.split("\n").slice(1, 3).map((l) => l.slice(l.lastIndexOf(":") + 4))).toEqual(["'my file'", " notes.txt"]);
  });

  it("sorts newest first with -t, largest first with -S, and reverses with -r", () => {
    const sh = createShell();
    expect(sh.run("ls -t ~/shop").stdout).toBe("data  scripts  README.md\n");
    expect(sh.run("ls -lt ~/shop").stdout.split("\n").slice(1, 4).map((l) => l.split(" ").at(-1))).toEqual(["data", "scripts", "README.md"]);
    expect(sh.run("ls -S ~/shop/data").stdout).toBe("orders.csv  customers.csv  products.csv\n");
    expect(sh.run("ls -lS ~/shop").stdout.split("\n").slice(1, 4).map((l) => l.split(" ").at(-1))).toEqual(["data", "scripts", "README.md"]);
    expect(sh.run("ls -r ~/shop").stdout).toBe("scripts  data  README.md\n");
    expect(sh.run("ls -tr ~/shop").stdout).toBe("README.md  scripts  data\n");
    expect(sh.run("ls -aS ~/shop").stdout).toBe(".  ..  data  scripts  README.md  .env\n");
  });

  it("lists every folder below with -R, each under its own header", () => {
    expect(createShell().run("ls -R ~/shop").stdout).toBe("/home/dev/shop:\nREADME.md  data  scripts\n\n/home/dev/shop/data:\ncustomers.csv  orders.csv  products.csv\n\n/home/dev/shop/scripts:\nbackup.sh\n");
    expect(createShell().run("cd ~/shop/scripts && ls -R").stdout).toBe(".:\nbackup.sh\n");
    const sh = createShell();
    sh.run("mkdir -p ~/shop/data/2026/q4");
    expect(sh.run("ls -R shop/data").stdout).toBe("shop/data:\n2026  customers.csv  orders.csv  products.csv\n\nshop/data/2026:\nq4\n\nshop/data/2026/q4:\n");
  });

  it("shows question marks for what's in a folder dev may read but not enter (Review Focus 5)", () => {
    const sh = createShell();
    sh.run("chmod -x shop/data");
    const r = sh.run("ls -l shop/data");
    expect(r.stderr).toBe(["customers.csv", "orders.csv", "products.csv"].map((n) => `ls: cannot access 'shop/data/${n}': Permission denied\n`).join(""));
    expect(r.stdout).toBe("total 0\n-????????? ? ? ? ?            ? customers.csv\n-????????? ? ? ? ?            ? orders.csv\n-????????? ? ? ? ?            ? products.csv\n");
    expect(r.exit).toBe(1);
    expect(outcomeOf(sh.run("ls shop/data"))).toEqual(["customers.csv  orders.csv  products.csv\n", "", 0]);
  });

  it("is listed among the commands", () => {
    const r = createShell().run("htop");
    expect(notes(r)).toMatch(/^This practice shell has: (.* )?bash .*cat cd .* ls .*whoami\n$/);
  });
});
