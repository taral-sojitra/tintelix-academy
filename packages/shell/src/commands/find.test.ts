import { describe, expect, it } from "vitest";
import { createShell, explainLine } from "../shell";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const lines = (...xs: string[]) => xs.map((x) => `${x}\n`).join("");

describe("find", () => {
  it("walks the tree, folder first, printing every path", () => {
    expect(createShell().run("find shop").stdout).toBe(lines("shop", "shop/.env", "shop/README.md", "shop/data", "shop/data/customers.csv", "shop/data/orders.csv", "shop/data/products.csv", "shop/scripts", "shop/scripts/backup.sh"));
    expect(createShell().run("find -name '*.sh'").stdout).toBe("./shop/scripts/backup.sh\n");
    expect(createShell().run("find shop -maxdepth 1").stdout).toBe(lines("shop", "shop/.env", "shop/README.md", "shop/data", "shop/scripts"));
  });

  it("keeps paths by name, type, size, age, owner and emptiness", () => {
    const sh = createShell();
    expect(sh.run("find shop -name '*.csv'").stdout).toBe(lines("shop/data/customers.csv", "shop/data/orders.csv", "shop/data/products.csv"));
    expect(sh.run("find shop -iname '*.CSV'").stdout.split("\n")[0]).toBe("shop/data/customers.csv");
    expect(sh.run("find shop -type d").stdout).toBe(lines("shop", "shop/data", "shop/scripts"));
    expect(sh.run("find shop -type f -size +1k").stdout).toBe(lines("shop/data/customers.csv", "shop/data/orders.csv"));
    expect(sh.run("find shop -type f -mtime -1").stdout).toBe(lines("shop/data/customers.csv", "shop/data/orders.csv", "shop/data/products.csv"));
    expect(sh.run("find shop -type f -mtime +7").stdout).toBe("shop/README.md\n");
    expect(sh.run("find shop -type f -newer shop/README.md").stdout).toBe(lines("shop/.env", "shop/data/customers.csv", "shop/data/orders.csv", "shop/data/products.csv", "shop/scripts/backup.sh"));
    expect(sh.run("find /var/log -user www-data").stdout).toBe(lines("/var/log/shop", "/var/log/shop/access.log", "/var/log/shop/error.log"));
    sh.run("touch shop/empty.txt");
    expect(sh.run("find shop -empty").stdout).toBe("shop/empty.txt\n");
  });

  it("rounds sizes up to the unit, so -size -1k finds nothing (Review Focus 3)", () => {
    const sh = createShell();
    expect(outcome(sh.run("find shop -size -1k"))).toEqual(["", "", 0]);
    expect(sh.run("find shop -size 1").stdout).toBe(lines("shop/.env", "shop/README.md", "shop/scripts/backup.sh"));
    expect(sh.run("find shop -size +2k").stdout).toBe(lines("shop", "shop/data", "shop/scripts"));
  });

  it("combines tests with -not, -o and parentheses", () => {
    const sh = createShell();
    expect(sh.run("find shop -not -name '*.csv' -type f").stdout).toBe(lines("shop/.env", "shop/README.md", "shop/scripts/backup.sh"));
    expect(sh.run("find shop -name '*.csv' -o -name '*.sh'").stdout).toBe(lines("shop/data/customers.csv", "shop/data/orders.csv", "shop/data/products.csv", "shop/scripts/backup.sh"));
    expect(sh.run("find shop \\( -name '*.md' -o -name '*.sh' \\) -print").stdout).toBe(lines("shop/README.md", "shop/scripts/backup.sh"));
  });

  it("runs a command on each match with -exec, or on all of them with +, and deletes with -delete", () => {
    const sh = createShell();
    expect(sh.run("find shop -name '*.csv' -exec head -n 1 {} \\;").stdout).toBe(lines("id,name,email,city,country,signed_up", "id,customer_id,ordered_at,status,total,coupon", "id,name,category,price,stock"));
    expect(sh.run("find shop -name '*.csv' -exec ls {} +").stdout).toBe("shop/data/customers.csv  shop/data/orders.csv  shop/data/products.csv\n");
    expect(sh.run("find shop -name '*.md' -exec cd {} \\;").stderr).toBe("find: ‘cd’: No such file or directory\n");
    sh.run("find shop/data -name 'c*' -delete");
    expect(sh.run("ls shop/data").stdout).toBe("orders.csv  products.csv\n");
  });

  it("names its failures as GNU does", () => {
    const sh = createShell();
    expect(outcome(sh.run("find nope"))).toEqual(["", "find: ‘nope’: No such file or directory\n", 1]);
    expect(sh.run("find shop -nme x").stderr).toBe("find: unknown predicate `-nme'\n");
    expect(sh.run("find shop -name").stderr).toBe("find: missing argument to `-name'\n");
    expect(sh.run("find shop -type q").stderr).toBe("find: Unknown argument to -type: q\n");
    expect(sh.run("find shop -exec echo {}").stderr).toBe("find: missing argument to `-exec'\n");
    expect(sh.run("find shop -user nosuch").stderr).toBe("find: ‘nosuch’ is not the name of a known user\n");
    expect(sh.run("find shop \\( -name b").stderr).toBe("find: invalid expression; I was expecting to find a ')' somewhere but did not see one.\n");
    expect(outcome(sh.run("find /root"))).toEqual(["/root\n", "find: ‘/root’: Permission denied\n", 1]);
  });

  it("can't use a pattern the shell already expanded (Review Focus 1)", () => {
    const r = createShell({ cwd: "/home/dev/shop/data" }).run("find . -name *.csv");
    expect(outcome(r)).toEqual(["", "find: paths must precede expression: `orders.csv'\nfind: possible unquoted pattern after predicate `-name'?\n", 1]);
    expect(createShell({ cwd: "/home/dev/shop/data" }).run("find . -name '*.csv'").stdout).toBe(lines("./customers.csv", "./orders.csv", "./products.csv"));
  });

  it("labels its paths, tests and actions in the breakdown", () => {
    const parts = explainLine(createShell(), "find ~/shop -name '*.csv' -exec head -n 1 {} \\;").map((p) => [p.text, p.label]);
    expect(parts).toEqual([
      ["find", "command"],
      ["~/shop", "path"],
      ["-name", "test"],
      ["'*.csv'", "pattern"],
      ["-exec", "action"],
      ["head", "command"],
      ["-n", "argument"],
      ["1", "argument"],
      ["{}", "each match"],
      ["\\;", "end"],
    ]);
    expect(createShell().run("which find").stdout).toBe("/usr/bin/find\n");
  });
});
