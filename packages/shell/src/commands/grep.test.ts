import { describe, expect, it } from "vitest";
import { createShell } from "../shell";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const ERR = "/var/log/shop/error.log";
const ACC = "/var/log/shop/access.log";
const ERRORS = ["2026-11-01T09:12:44Z ERROR payment provider timed out after 10s (order 61)", "2026-11-01T09:12:44Z WARN retrying payment for order 61 (attempt 2 of 3)", "2026-11-01T09:31:07Z ERROR payment provider timed out after 10s (order 62)", "2026-11-01T09:47:03Z ERROR database connection reset; reconnecting"];
const lines = (...xs: string[]) => xs.map((x) => `${x}\n`).join("");

describe("grep", () => {
  it("prints the lines that match, ignoring case with -i, counting with -c, numbering with -n", () => {
    const sh = createShell();
    expect(outcome(sh.run(`grep ERROR ${ERR}`))).toEqual([lines(ERRORS[0]!, ERRORS[2]!, ERRORS[3]!), "", 0]);
    expect(sh.run(`grep -i error ${ERR}`).stdout).toBe(lines(ERRORS[0]!, ERRORS[2]!, ERRORS[3]!));
    expect(sh.run(`grep -c POST ${ACC}`).stdout).toBe("10\n");
    expect(sh.run(`grep -n 'order 6' ${ERR}`).stdout).toBe(lines(`1:${ERRORS[0]}`, `2:${ERRORS[1]}`, `3:${ERRORS[2]}`));
    expect(sh.run(`grep -v ERROR ${ERR}`).stdout).toBe(lines(ERRORS[1]!));
    expect(outcome(sh.run("grep nope shop/README.md"))).toEqual(["", "", 1]);
  });

  it("searches folders with -r, naming each file, and lists only names with -l", () => {
    const sh = createShell();
    expect(sh.run("grep -ri payment shop").stdout).toBe("shop/.env:PAYMENT_API_KEY=pay_live_4f8a1c9e2b7d6a3f\n");
    expect(sh.run("grep -rn PAYMENT shop").stdout).toBe("shop/.env:2:PAYMENT_API_KEY=pay_live_4f8a1c9e2b7d6a3f\n");
    expect(sh.run("grep -rl shop-api ~/shop").stdout).toBe("/home/dev/shop/README.md\n");
    expect(createShell({ cwd: "/home/dev/shop" }).run("grep -ril payment").stdout).toBe(".env\n");
    expect(sh.run("grep -rc payment shop").stdout).toBe("shop/.env:0\nshop/README.md:0\nshop/data/customers.csv:0\nshop/data/orders.csv:0\nshop/data/products.csv:0\nshop/scripts/backup.sh:0\n");
    expect(sh.run(`grep -c ERROR ${ERR} ${ACC}`).stdout).toBe(`${ERR}:3\n${ACC}:0\n`);
    expect(sh.run(`grep -h ERROR ${ERR} ${ACC}`).stdout).toBe(lines(ERRORS[0]!, ERRORS[2]!, ERRORS[3]!));
  });

  it("names only the files -r found inside a folder, not a single file it was given (final review)", () => {
    const sh = createShell();
    expect(sh.run("grep -ri database ~/shop/.env").stdout).toBe("DATABASE_URL=postgres://shop:plum-river-42@localhost:5432/shop\n");
    expect(sh.run(`grep -rc payment ${ERR}`).stdout).toBe("3\n");
    expect(sh.run(`grep -rH WARN ${ERR}`).stdout).toBe(`${ERR}:${ERRORS[1]}\n`);
    expect(sh.run("grep -r PAYMENT ~/shop/.env ~/shop/README.md").stdout).toBe("/home/dev/shop/.env:PAYMENT_API_KEY=pay_live_4f8a1c9e2b7d6a3f\n");
    expect(sh.run("grep -r shop-api ~/shop").stdout).toBe("/home/dev/shop/README.md:The shop's API runs on this server as the shop-api service.\n");
  });

  it("refuses [:class:] outside brackets, as GNU does (final review)", () => {
    const sh = createShell();
    const msg = "grep: character class syntax is [[:space:]], not [:space:]\n";
    expect(outcome(sh.run(`grep '[:digit:]' ${ERR}`))).toEqual(["", msg, 2]);
    expect(sh.run(`grep -E '[^:upper:]' ${ERR}`).stderr).toBe(msg);
    expect(sh.run(`grep -c '[[:digit:]]' ${ERR}`).stdout).toBe("4\n");
    expect(sh.run(`grep -c '[:a]' ${ERR}`).exit).toBe(0);
    expect(sh.run(`grep -c '[::]' ${ERR}`).exit).toBe(0);
  });

  it("reads -E, -w, -o, -F and several -e patterns as GNU does", () => {
    const sh = createShell();
    expect(sh.run(`grep -E 'POST|500' ${ACC} | head -n 1`).stdout).toContain('"POST /v1/payments HTTP/1.1" 500 151');
    expect(sh.run(`grep -cE 'POST|500' ${ACC}`).stdout).toBe(sh.run(`grep -c 'POST\\|500' ${ACC}`).stdout);
    expect(sh.run(`grep -cw 99 ${ACC}`).stdout).toBe("4\n");
    expect(sh.run(`grep -o 'HTTP/1.1" [0-9]*' ${ACC} | head -n 3`).stdout).toBe('HTTP/1.1" 200\nHTTP/1.1" 200\nHTTP/1.1" 500\n');
    expect(sh.run("grep -F . shop/README.md | head -n 2").stdout).toBe("The shop's API runs on this server as the shop-api service.\n- scripts/backup.sh: the nightly backup\n");
    expect(sh.run("grep -e data -e env shop/README.md").stdout).toBe("- data/: last night's CSV exports of the database\n- .env: passwords and keys (keep it private)\n");
    expect(outcome(sh.run(`grep -q ERROR ${ERR}`))).toEqual(["", "", 0]);
  });

  it("names its failures as GNU does, with exit 2", () => {
    const sh = createShell();
    expect(outcome(sh.run("grep x nope"))).toEqual(["", "grep: nope: No such file or directory\n", 2]);
    expect(sh.run("grep x shop").stderr).toBe("grep: shop: Is a directory\n");
    expect(outcome(sh.run("grep -E '(' shop/README.md"))).toEqual(["", "grep: Unmatched ( or \\(\n", 2]);
    expect(outcome(sh.run("grep"))).toEqual(["", "Usage: grep [OPTION]... PATTERNS [FILE]...\nTry 'grep --help' for more information.\n", 2]);
    expect(sh.run("grep -r x /root").stderr).toBe("grep: /root: Permission denied\n");
  });

  it("marks matches only in a terminal, so pipes and files get plain text (Review Focus 5)", () => {
    const sh = createShell();
    const r = sh.run(`grep ERROR ${ERR}`);
    expect(r.chunks.filter((c) => c.stream === "match").map((c) => c.text)).toEqual(["ERROR", "ERROR", "ERROR"]);
    expect(sh.run(`grep ERROR ${ERR} | wc -l`).chunks.some((c) => c.stream === "match")).toBe(false);
    sh.run(`grep ERROR ${ERR} > found.txt`);
    expect(sh.run("cat found.txt").stdout).toBe(r.stdout);
    expect(sh.run("which grep").stdout).toBe("/usr/bin/grep\n");
  });
});
