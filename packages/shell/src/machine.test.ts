import { describe, expect, it } from "vitest";
import { createShell, NOW } from "./shell";
import type { Node } from "./fs";

function walk(node: Node, path: string, out: [string, Node][] = []): [string, Node][] {
  out.push([path, node]);
  for (const [name, child] of node.children ?? []) walk(child, `${path === "/" ? "" : path}/${name}`, out);
  return out;
}

describe("the shop server", () => {
  it("logs dev in at home on shop-server", () => {
    const sh = createShell();
    expect(sh.prompt()).toBe("dev@shop-server:~$ ");
    expect(sh.run("cat /etc/hostname").stdout).toBe("shop-server\n");
    expect(createShell({ user: "root" }).prompt()).toBe("root@shop-server:~# ");
  });

  it("keeps the shop's tables as CSV files with the SQL column names", () => {
    const products = createShell().run("cat ~/shop/data/products.csv").stdout;
    expect(products.startsWith("id,name,category,price,stock\n1,Wireless Earbuds,Electronics,2499,")).toBe(true);
    expect(products.trimEnd().split("\n")).toHaveLength(16);
    expect(createShell().run("cat ~/shop/data/orders.csv").stdout.split("\n")[0]).toBe("id,customer_id,ordered_at,status,total,coupon");
  });

  it("has an access log in the combined format, readable by dev through the adm group", () => {
    const log = createShell().run("cat /var/log/shop/access.log");
    expect(log.exit).toBe(0);
    const lines = log.stdout.trimEnd().split("\n");
    expect(lines.length).toBe(48);
    for (const l of lines) expect(l).toMatch(/^\d+\.\d+\.\d+\.\d+ - - \[01\/Nov\/2026:09:\d\d:\d\d \+0000\] "(GET|POST) \/v1\/\S+ HTTP\/1\.1" \d{3} \d+ "-" "[^"]+"$/);
  });

  it("dates every file before now", () => {
    const sh = createShell();
    for (const [path, node] of walk(sh.fs.lstat("/")!, "/")) expect(node.mtime, path).toBeLessThan(NOW);
  });
});
