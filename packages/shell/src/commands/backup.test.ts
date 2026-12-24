import { describe, expect, it } from "vitest";
import { createShell } from "../shell";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const lines = (...xs: string[]) => xs.map((x) => `${x}\n`).join("");

describe("pg_dump", () => {
  it("prints the shop database as PostgreSQL 16's plain dump", () => {
    const sh = createShell();
    expect(sh.run("pg_dump shop | head -n 6").stdout).toBe(lines("--", "-- PostgreSQL database dump", "--", "", "-- Dumped from database version 16.4 (Ubuntu 16.4-0ubuntu0.24.04.2)", "-- Dumped by pg_dump version 16.4 (Ubuntu 16.4-0ubuntu0.24.04.2)"));
    expect(sh.run("pg_dump shop | grep '^COPY'").stdout).toBe(
      lines("COPY public.customers (id, name, email, city, country, signed_up) FROM stdin;", "COPY public.orders (id, customer_id, ordered_at, status, total, coupon) FROM stdin;", "COPY public.products (id, name, category, price, stock) FROM stdin;"),
    );
    expect(sh.run("pg_dump shop | grep -c '^[0-9]'").stdout).toBe("95\n");
    expect(sh.run("pg_dump shop | grep 'Aarav Shah'").stdout).toBe("1\tAarav Shah\taarav.shah@example.com\tAhmedabad\tIndia\t2025-01-14\n");
    expect(sh.run("pg_dump shop | tail -n 4").stdout).toBe(lines("--", "-- PostgreSQL database dump complete", "--", ""));
  });

  it("connects only as a role the database knows, to a database it has", () => {
    const sh = createShell();
    expect(outcome(sh.run("sudo -u www-data pg_dump shop"))).toEqual(["", 'pg_dump: error: connection to server on socket "/var/run/postgresql/.s.PGSQL.5432" failed: FATAL:  role "www-data" does not exist\n', 1]);
    expect(sh.run("pg_dump nope").stderr).toBe('pg_dump: error: connection to server on socket "/var/run/postgresql/.s.PGSQL.5432" failed: FATAL:  database "nope" does not exist\n');
    expect(sh.run("pg_dump").stderr).toBe('pg_dump: error: connection to server on socket "/var/run/postgresql/.s.PGSQL.5432" failed: FATAL:  database "dev" does not exist\n');
  });
});

describe("gzip", () => {
  it("compresses its input the same way every time, to about a quarter of its size", () => {
    const sh = createShell();
    const size = Number(sh.run("pg_dump shop | gzip | wc -c").stdout);
    const full = Number(sh.run("pg_dump shop | wc -c").stdout);
    expect(Number(createShell().run("pg_dump shop | gzip | wc -c").stdout)).toBe(size);
    expect(size / full).toBeGreaterThan(0.2);
    expect(size / full).toBeLessThan(0.35);
  });

  it("won't write compressed data to a terminal, and replaces a file with file.gz", () => {
    const sh = createShell();
    expect(outcome(sh.run("echo hi | gzip"))).toEqual(["", "gzip: compressed data not written to a terminal. Use -f to force compression.\nFor help, type: gzip -h\n", 1]);
    sh.run("echo hello > notes.txt && gzip notes.txt");
    expect(sh.run("ls").stdout).toBe("notes.txt.gz  shop\n");
    expect(outcome(sh.run("gzip nope"))).toEqual(["", "gzip: nope: No such file or directory\n", 1]);
  });
});

describe("run-parts", () => {
  it("runs a folder's programs, and is silent when there are none", () => {
    const sh = createShell();
    expect(outcome(sh.run("run-parts --report /etc/cron.hourly"))).toEqual(["", "", 0]);
    expect(outcome(sh.run("run-parts /nope"))).toEqual(["", "run-parts: failed to open directory /nope: No such file or directory\n", 1]);
  });
});

describe("the nightly backup", () => {
  it("writes a dated, compressed dump when root runs it, and fails for dev, who can't write /var/backups", () => {
    const sh = createShell();
    expect(outcome(sh.run("sudo bash /home/dev/shop/scripts/backup.sh"))).toEqual(["", "", 0]);
    expect(sh.run("ls -l /var/backups").stdout).toMatch(/^total \d+\n-rw-r--r-- 1 root root +\d+ Nov {2}1 10:00 shop-2026-11-01\.sql\.gz\n$/);
    const dev = createShell();
    dev.run("chmod u+x shop/scripts/backup.sh");
    expect(outcome(dev.run("shop/scripts/backup.sh"))).toEqual(["", "shop/scripts/backup.sh: line 4: /var/backups/shop-2026-11-01.sql.gz: Permission denied\n", 1]);
  });

  it("is scheduled in /etc/cron.d, and pg_dump, gzip and run-parts are programs", () => {
    const sh = createShell();
    expect(sh.run("cat /etc/cron.d/shop-backup").stdout).toBe(lines("# The shop's nightly database backup", "0 2 * * * root /home/dev/shop/scripts/backup.sh"));
    expect(sh.run("which pg_dump gzip run-parts").stdout).toBe(lines("/usr/bin/pg_dump", "/usr/bin/gzip", "/usr/bin/run-parts"));
  });
});
