import { describe, expect, it } from "vitest";
import { fnmatch } from "./glob";
import { createShell } from "./shell";

describe("fnmatch", () => {
  const m = (p: string, n: string, period = true) => fnmatch(p, n, { period, pathname: true });
  it("matches *, ? and brackets as bash does", () => {
    expect([m("*.csv", "orders.csv"), m("*.csv", "orders.txt"), m("?????.csv", "orders.csv"), m("??????.csv", "orders.csv")]).toEqual([true, false, false, true]);
    expect([m("[co]*", "orders.csv"), m("[!c]*", "customers.csv"), m("[^c]*", "orders.csv"), m("[a-p]*", "products.csv")]).toEqual([true, false, true, true]);
    expect([m("[[:lower:]]*s.csv", "orders.csv"), m("[[:digit:]]*", "2026"), m("[]]", "]"), m("[", "[")]).toEqual([true, true, true, true]);
    expect([m("\\*", "*"), m("\\*", "x"), m("*", "a/b")]).toEqual([true, false, false]);
  });
  it("keeps a leading dot for patterns that start with one, unless told otherwise", () => {
    expect([m("*", ".env"), m(".*", ".env"), m("*", ".env", false), m("?env", ".env", false)]).toEqual([false, true, true, true]);
  });
});

describe("glob expansion", () => {
  const echo = (line: string, cwd?: string) => createShell(cwd ? { cwd } : {}).run(line).stdout;
  it("expands unquoted patterns to sorted names, hidden ones only for a leading dot (Review Focus 1)", () => {
    expect(echo("echo *.csv", "/home/dev/shop/data")).toBe("customers.csv orders.csv products.csv\n");
    expect(echo("echo shop/*")).toBe("shop/README.md shop/data shop/scripts\n");
    expect(echo("echo shop/.*")).toBe("shop/.env\n");
    expect(echo("echo */*.md")).toBe("shop/README.md\n");
    expect(echo("echo /var/log/shop/*.log")).toBe("/var/log/shop/access.log /var/log/shop/error.log\n");
    expect(echo("echo shop/data/[!c]*")).toBe("shop/data/orders.csv shop/data/products.csv\n");
    expect(echo("echo ~/shop/*.md")).toBe("/home/dev/shop/README.md\n");
  });
  it("leaves quoted, escaped and unmatched patterns as typed", () => {
    expect(echo("echo 'shop/*' \"shop/*\" shop/\\*")).toBe("shop/* shop/* shop/*\n");
    expect(createShell().run("ls *.txt").stderr).toBe("ls: cannot access '*.txt': No such file or directory\n");
    expect(echo("echo /root/*")).toBe("/root/*\n");
    expect(echo("echo shop/data/*.CSV")).toBe("shop/data/*.CSV\n");
  });
});
