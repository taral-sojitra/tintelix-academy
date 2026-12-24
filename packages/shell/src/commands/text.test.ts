import { describe, expect, it } from "vitest";
import { createShell, explainLine } from "../shell";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const lines = (...xs: string[]) => xs.map((x) => `${x}\n`).join("");
const inData = () => createShell({ cwd: "/home/dev/shop/data" });
const LOG = "/var/log/shop/access.log";

describe("wc", () => {
  it("pads its counts to the width of the files' total size, or 7 for a pipe", () => {
    const sh = inData();
    expect(sh.run("wc orders.csv").stdout).toBe("  61   61 2035 orders.csv\n");
    expect(sh.run("wc -l *.csv").stdout).toBe(lines("  21 customers.csv", "  61 orders.csv", "  16 products.csv", "  98 total"));
    expect(sh.run("wc -lw products.csv").stdout).toBe(" 16  34 products.csv\n");
    expect(sh.run("cat orders.csv | wc").stdout).toBe("     61      61    2035\n");
    expect(sh.run("wc < products.csv").stdout).toBe(" 16  34 516\n");
    expect(sh.run("wc -l products.csv -").stdout).toBe(lines("     16 products.csv", "      0 -", "     16 total"));
  });

  it("prints one count of one input with no padding", () => {
    const sh = inData();
    expect(sh.run("cat orders.csv | wc -l").stdout).toBe("61\n");
    expect(sh.run("wc -l products.csv").stdout).toBe("16 products.csv\n");
    expect(sh.run("head -3 products.csv | wc -m").stdout).toBe("103\n");
  });

  it("reports a folder or a missing file and keeps counting the rest", () => {
    const sh = inData();
    expect(outcome(sh.run("wc -l ."))).toEqual(["0 .\n", "wc: .: Is a directory\n", 1]);
    expect(outcome(sh.run("wc nope products.csv"))).toEqual([lines(" 16  34 516 products.csv", " 16  34 516 total"), "wc: nope: No such file or directory\n", 1]);
    expect(sh.run("wc . products.csv").stdout).toBe(lines("      0       0       0 .", "     16      34     516 products.csv", "     16      34     516 total"));
  });
});

describe("sort and uniq", () => {
  it("counts each value once sorted: categories, order statuses, visitors and status codes", () => {
    const sh = inData();
    expect(sh.run("cut -d, -f3 products.csv | sort | uniq -c | sort -rn").stdout).toBe(lines("      5 Electronics", "      4 Home", "      3 Fitness", "      3 Books", "      1 category"));
    expect(sh.run("cut -d, -f4 orders.csv | sort | uniq -c").stdout).toBe(lines("     12 cancelled", "     32 delivered", "      2 placed", "     14 shipped", "      1 status"));
    expect(sh.run(`cut -d' ' -f1 ${LOG} | sort | uniq -c | sort -rn | head -5`).stdout).toBe(lines("     13 192.0.2.15", "     12 198.51.100.61", "     11 198.51.100.23", "      7 203.0.113.42", "      5 203.0.113.7"));
    expect(sh.run(`cut -d' ' -f9 ${LOG} | sort | uniq -c | sort -rn`).stdout).toBe(lines("     34 200", "      8 201", "      4 404", "      2 500"));
  });

  it("sorts by a field, as numbers, folded, unique, and breaks ties by the whole line", () => {
    const sh = inData();
    expect(sh.run("sort -t, -k4 -n products.csv | head -4").stdout).toBe(lines("id,name,category,price,stock", "12,Notebook Pack,Books,249,400", "15,Skipping Rope,Fitness,499,150", "5,USB-C Cable,Electronics,499,500"));
    expect(sh.run("sort -t, -k4,4nr products.csv | head -3").stdout).toBe(lines("2,Smart Watch,Electronics,5999,45", "4,Bluetooth Speaker,Electronics,3499,60", "1,Wireless Earbuds,Electronics,2499,120"));
    expect(sh.run("sort -t, -k3,3 -k4,4n products.csv | head -4").stdout).toBe(lines("12,Notebook Pack,Books,249,400", "10,The Pragmatic Coder,Books,599,70", "11,Data at Scale,Books,899,35", "5,USB-C Cable,Electronics,499,500"));
    expect(sh.run("sort -u products.csv | head -3").stdout).toBe(lines("1,Wireless Earbuds,Electronics,2499,120", "10,The Pragmatic Coder,Books,599,70", "11,Data at Scale,Books,899,35"));
    sh.run("echo b > f; echo B >> f; echo a >> f; echo A >> f; echo 10 > n; echo 9 >> n; echo x >> n; echo -3 >> n");
    expect(sh.run("sort f").stdout).toBe(lines("A", "B", "a", "b"));
    expect(sh.run("sort -f f").stdout).toBe(lines("A", "a", "B", "b"));
    expect(sh.run("sort -fu f").stdout).toBe(lines("a", "b"));
    expect(sh.run("sort -r f").stdout).toBe(lines("b", "a", "B", "A"));
    expect(sh.run("sort -n n").stdout).toBe(lines("-3", "x", "9", "10"));
  });

  it("finds nothing to sort in a file its own redirect emptied, and sorts it in place with -o (Review Focus 4)", () => {
    const sh = inData();
    sh.run("echo b > f; echo a >> f");
    expect(outcome(sh.run("sort f > f"))).toEqual(["", "", 0]);
    expect(sh.run("wc -c f").stdout).toBe("0 f\n");
    sh.run("echo b > g; echo a >> g");
    sh.run("sort -o g g");
    expect(sh.run("cat g").stdout).toBe(lines("a", "b"));
  });

  it("keeps or drops repeated neighbours with uniq", () => {
    const sh = inData();
    sh.run("echo a > f; echo a >> f; echo b >> f; echo a >> f");
    expect(sh.run("uniq f").stdout).toBe(lines("a", "b", "a"));
    expect(sh.run("uniq -c f").stdout).toBe(lines("      2 a", "      1 b", "      1 a"));
    expect(sh.run("uniq -d f").stdout).toBe("a\n");
    expect(sh.run("uniq -u f").stdout).toBe(lines("b", "a"));
    expect(sh.run("cut -d, -f3 products.csv | uniq -c | head -3").stdout).toBe(lines("      1 category", "      5 Electronics", "      4 Home"));
  });

  it("names its failures as GNU does", () => {
    const sh = inData();
    expect(outcome(sh.run("sort nope"))).toEqual(["", "sort: cannot read: nope: No such file or directory\n", 2]);
    expect(outcome(sh.run("sort products.csv nope"))).toEqual(["", "sort: cannot read: nope: No such file or directory\n", 2]);
    expect(outcome(sh.run("sort ."))).toEqual(["", "sort: read failed: .: Is a directory\n", 2]);
    expect(outcome(sh.run("sort -t, -k0 products.csv"))).toEqual(["", "sort: field number is zero: invalid field specification ‘0’\n", 2]);
    expect(outcome(sh.run("uniq nope"))).toEqual(["", "uniq: nope: No such file or directory\n", 1]);
    expect(outcome(sh.run("uniq ."))).toEqual(["", "uniq: error reading '.': Is a directory\n", 1]);
    expect(outcome(sh.run("uniq a b c"))).toEqual(["", "uniq: extra operand ‘c’\nTry 'uniq --help' for more information.\n", 1]);
  });
});

describe("cut", () => {
  it("picks fields by a delimiter, or characters by position", () => {
    const sh = inData();
    expect(sh.run("cut -d, -f2,4 products.csv | head -3").stdout).toBe(lines("name,price", "Wireless Earbuds,2499", "Smart Watch,5999"));
    expect(sh.run("cut -d, -f2- products.csv | head -2").stdout).toBe(lines("name,category,price,stock", "Wireless Earbuds,Electronics,2499,120"));
    expect(sh.run("cut -d, -f-2 products.csv | head -2").stdout).toBe(lines("id,name", "1,Wireless Earbuds"));
    expect(sh.run("cut -c1-10 products.csv | head -3").stdout).toBe(lines("id,name,ca", "1,Wireless", "2,Smart Wa"));
    // The default delimiter is a tab: a line without one is printed whole, unless -s.
    expect(sh.run("cut -f2 products.csv | head -1").stdout).toBe("id,name,category,price,stock\n");
    expect(sh.run("cut -f2 -s products.csv")).toMatchObject({ stdout: "", exit: 0 });
  });

  it("names its failures as GNU does", () => {
    const sh = inData();
    const tryLine = "Try 'cut --help' for more information.\n";
    expect(outcome(sh.run("cut products.csv"))).toEqual(["", `cut: you must specify a list of bytes, characters, or fields\n${tryLine}`, 1]);
    expect(sh.run("cut -f0 products.csv").stderr).toBe(`cut: fields are numbered from 1\n${tryLine}`);
    expect(sh.run("cut -c0 products.csv").stderr).toBe(`cut: byte/character positions are numbered from 1\n${tryLine}`);
    expect(sh.run("cut -f x products.csv").stderr).toBe(`cut: invalid field value ‘x’\n${tryLine}`);
    expect(sh.run("cut -d,, -f1 products.csv").stderr).toBe(`cut: the delimiter must be a single character\n${tryLine}`);
    expect(sh.run("cut -c1 -f2 products.csv").stderr).toBe(`cut: only one list may be specified\n${tryLine}`);
    expect(sh.run("cut -d, -c1 products.csv").stderr).toBe(`cut: an input delimiter may be specified only when operating on fields\n${tryLine}`);
    expect(sh.run("cut -d, -f3-2 products.csv").stderr).toBe(`cut: invalid decreasing range\n${tryLine}`);
    expect(outcome(sh.run("cut -d, -f1 nope"))).toEqual(["", "cut: nope: No such file or directory\n", 1]);
  });
});

describe("tr", () => {
  it("translates, deletes and squeezes characters from its input", () => {
    const sh = inData();
    expect(sh.run("head -2 products.csv | tr a-z A-Z").stdout).toBe(lines("ID,NAME,CATEGORY,PRICE,STOCK", "1,WIRELESS EARBUDS,ELECTRONICS,2499,120"));
    expect(sh.run("head -1 products.csv | tr ',' '\\t'").stdout).toBe("id\tname\tcategory\tprice\tstock\n");
    expect(sh.run("head -1 products.csv | tr -d ,").stdout).toBe("idnamecategorypricestock\n");
    expect(sh.run("echo 'a   b  c' | tr -s ' '").stdout).toBe("a b c\n");
    expect(sh.run("echo hello | tr '[:lower:]' '[:upper:]'").stdout).toBe("HELLO\n");
    expect(sh.run("echo hello | tr lo x").stdout).toBe("hexxx\n");
    expect(sh.run("echo 'Hi 5' | tr -d '[:digit:]'").stdout).toBe("Hi \n");
  });

  it("reads only its input, never a file named after the sets", () => {
    const sh = inData();
    expect(outcome(sh.run("tr a b products.csv"))).toEqual(["", "tr: extra operand ‘products.csv’\nTry 'tr --help' for more information.\n", 1]);
    expect(sh.run("tr").stderr).toBe("tr: missing operand\nTry 'tr --help' for more information.\n");
    expect(sh.run("echo hi | tr el").stderr).toBe("tr: missing operand after ‘el’\nTwo strings must be given when translating.\nTry 'tr --help' for more information.\n");
    expect(outcome(sh.run("echo hi | tr z-a x"))).toEqual(["", "tr: range-endpoints of 'z-a' are in reverse collating sequence order\n", 1]);
  });
});

describe("tee", () => {
  it("passes its input on and keeps a copy in each file", () => {
    const sh = inData();
    expect(sh.run("echo hi | tee out.txt").stdout).toBe("hi\n");
    expect(sh.run("echo more | tee -a out.txt > /dev/null").stdout).toBe("");
    expect(sh.run("cat out.txt").stdout).toBe(lines("hi", "more"));
    expect(outcome(sh.run("echo hi | tee ."))).toEqual(["hi\n", "tee: .: Is a directory\n", 1]);
  });
});

describe("the new programs", () => {
  it("live in /usr/bin and label their options", () => {
    expect(createShell().run("which wc sort uniq cut tr tee").stdout).toBe(lines("/usr/bin/wc", "/usr/bin/sort", "/usr/bin/uniq", "/usr/bin/cut", "/usr/bin/tr", "/usr/bin/tee"));
    const parts = explainLine(createShell(), "sort -t, -k4,4nr products.csv").map((p) => [p.text, p.label]);
    expect(parts).toEqual([["sort", "command"], ["-t,", "option"], ["-k4,4nr", "option"], ["products.csv", "file"]]);
  });
});
