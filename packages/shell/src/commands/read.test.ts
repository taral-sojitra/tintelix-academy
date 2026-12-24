import { describe, expect, it } from "vitest";
import { createShell, explainLine, NOW } from "../shell";

const notes = (r: { chunks: { stream: string; text: string }[] }) => r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("");
const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const linesOf = (path: string) => createShell().run(`cat ${path}`).stdout.match(/[^\n]*\n|[^\n]+$/g)!;
const ORDERS = "~/shop/data/orders.csv";

describe("head", () => {
  it("prints the first ten lines, or as many as -n says, however it's written", () => {
    const sh = createShell();
    const orders = linesOf(ORDERS);
    expect(outcome(sh.run(`head ${ORDERS}`))).toEqual([orders.slice(0, 10).join(""), "", 0]);
    for (const opt of ["-n 3", "-n3", "-3", "--lines=3"]) expect(sh.run(`head ${opt} ${ORDERS}`).stdout, opt).toBe(orders.slice(0, 3).join(""));
    expect(sh.run(`head -n -2 ${ORDERS}`).stdout).toBe(orders.slice(0, -2).join(""));
    expect(sh.run(`cat ${ORDERS} | head -n 2`).stdout).toBe(orders.slice(0, 2).join(""));
  });

  it("heads each of several files with its name", () => {
    expect(createShell().run(`head -n 1 shop/README.md ${ORDERS}`).stdout).toBe("==> shop/README.md <==\n# Tintelix Shop\n\n==> /home/dev/shop/data/orders.csv <==\nid,customer_id,ordered_at,status,total,coupon\n");
    expect(createShell().run("head -n 1 nope shop/README.md").stdout).toBe("==> shop/README.md <==\n# Tintelix Shop\n");
  });

  it("names each failure as GNU does", () => {
    const sh = createShell();
    expect(outcome(sh.run("head nope"))).toEqual(["", "head: cannot open 'nope' for reading: No such file or directory\n", 1]);
    expect(sh.run("head shop").stderr).toBe("head: error reading 'shop': Is a directory\n");
    expect(sh.run("head -n x shop/README.md").stderr).toBe("head: invalid number of lines: ‘x’\n");
    expect(sh.run("head -n").stderr).toBe("head: option requires an argument -- 'n'\nTry 'head --help' for more information.\n");
    const denied = sh.run("head /etc/shadow");
    expect(denied.stderr).toBe("head: cannot open '/etc/shadow' for reading: Permission denied\n");
    expect(notes(denied)).toBe("/etc/shadow is -rw-r----- root shadow: reading it needs root or group shadow, and you are dev.\n");
  });
});

describe("tail", () => {
  it("prints the last ten lines, the last -n, or from line +N", () => {
    const sh = createShell();
    const orders = linesOf(ORDERS);
    expect(sh.run(`tail ${ORDERS}`).stdout).toBe(orders.slice(-10).join(""));
    expect(sh.run("tail -n 2 /var/log/shop/error.log").stdout).toBe(linesOf("/var/log/shop/error.log").slice(-2).join(""));
    expect(sh.run(`tail -3 ${ORDERS}`).stdout).toBe(orders.slice(-3).join(""));
    expect(sh.run(`tail -n +2 ${ORDERS}`).stdout).toBe(orders.slice(1).join(""));
    expect(sh.run(`tail --lines=+14 ${ORDERS}`).stdout).toBe(orders.slice(13).join(""));
    expect(sh.run(`tail -n 0 ${ORDERS}`).stdout).toBe("");
    expect(sh.run("tail -n x f").stderr).toBe("tail: invalid number of lines: ‘x’\n");
  });

  it("takes GNU's old forms, tail +N and tail -Nf, with one file (final review)", () => {
    const sh = createShell();
    const orders = linesOf(ORDERS);
    expect(outcome(sh.run(`tail +2 ${ORDERS}`))).toEqual([orders.slice(1).join(""), "", 0]);
    expect(sh.run("tail +15 ~/shop/data/products.csv").stdout).toBe(linesOf("~/shop/data/products.csv").slice(14).join(""));
    const follow = sh.run("tail -3f /var/log/shop/access.log");
    expect(follow.stdout.split("\n").slice(0, -1)).toHaveLength(6);
    expect(notes(follow)).toContain("tail -f keeps showing new lines");
    expect(sh.run(`tail +2 ${ORDERS} shop/README.md`).stderr).toBe("tail: cannot open '+2' for reading: No such file or directory\n");
    const parts = explainLine(sh, `tail +2 ${ORDERS}`);
    expect(parts[1]).toMatchObject({ text: "+2", role: "option", note: "+2: the old way to write -n +2, from line 2 to the end" });
  });

  it("follows the access log with -f: new requests arrive while the clock moves on a minute", () => {
    const sh = createShell();
    const before = linesOf("/var/log/shop/access.log");
    const r = sh.run("tail -f /var/log/shop/access.log");
    const out = r.stdout.split("\n").slice(0, -1);
    expect(out.slice(0, 10)).toEqual(before.slice(-10).map((l) => l.trimEnd()));
    expect(out).toHaveLength(13);
    for (const l of out.slice(10)) expect(l).toMatch(/^\d+\.\d+\.\d+\.\d+ - - \[01\/Nov\/2026:10:00:\d\d \+0000\] "(GET|POST) \/v1\/\S+ HTTP\/1\.1" \d{3} \d+ "-" "[^"]+"$/);
    expect(notes(r)).toBe("tail -f keeps showing new lines until you press Ctrl+C. This practice shell waits one minute of its clock, then stops.\n");
    expect(sh.now).toBe(NOW + 60);
    expect(sh.run("cat /var/log/shop/access.log").stdout.split("\n")).toHaveLength(52);
    const again = sh.run("tail -n 0 -f /var/log/shop/access.log").stdout.split("\n").slice(0, -1);
    expect(again).toHaveLength(3);
    for (const l of again) expect(l).toMatch(/:10:01:\d\d \+0000\]/);
    expect(outcome(sh.run("tail -n 1 -f shop/README.md"))).toEqual(["- .env: passwords and keys (keep it private)\n", "", 0]);
    expect(sh.run("tail -f nope").stderr).toBe("tail: cannot open 'nope' for reading: No such file or directory\ntail: no files remaining\n");
  });
});

describe("less", () => {
  it("pages a file in the terminal, printing nothing, and acts like cat in a pipe", () => {
    const sh = createShell();
    const log = sh.run("cat /var/log/shop/access.log").stdout;
    const r = sh.run("less /var/log/shop/access.log");
    expect([r.stdout, r.stderr, r.exit, r.pager]).toEqual(["", "", 0, { name: "/var/log/shop/access.log", text: log }]);
    const piped = sh.run("less shop/README.md | cat");
    expect([piped.stdout, piped.pager]).toEqual([sh.run("cat shop/README.md").stdout, undefined]);
    expect(sh.run("cat shop/README.md | less").pager).toEqual({ name: "standard input", text: sh.run("cat shop/README.md").stdout });
  });

  it("says what it can't open, in its own words", () => {
    const sh = createShell();
    expect(outcome(sh.run("less nope"))).toEqual(["", "nope: No such file or directory\n", 0]);
    expect(sh.run("less shop").stderr).toBe("shop is a directory\n");
    expect(sh.run("less /etc/shadow").stderr).toBe("/etc/shadow: Permission denied\n");
    expect(sh.run("less").stderr).toBe('Missing filename ("less --help" for help)\n');
    expect(sh.run("less nope").pager).toBeUndefined();
  });

  it("are programs in /usr/bin", () => {
    expect(createShell().run("which head tail less").stdout).toBe("/usr/bin/head\n/usr/bin/tail\n/usr/bin/less\n");
  });
});
