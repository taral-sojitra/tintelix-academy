import { describe, expect, it } from "vitest";
import { createShell } from "../shell";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const notes = (r: { chunks: { stream: string; text: string }[] }) => r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("");
const lines = (...xs: string[]) => xs.map((x) => `${x}\n`).join("");
const PKG = "/srv/shop-api/package.json";
const withJq = () => {
  const sh = createShell();
  sh.run("sudo apt install -y jq");
  return sh;
};

describe("jq", () => {
  it("isn't there until it's installed, and the note says which package has it", () => {
    const r = createShell().run("jq --version");
    expect([r.stderr, r.exit, notes(r)]).toEqual(["bash: jq: command not found\n", 127, "jq isn't installed on this server; the jq package has it: sudo apt install jq\n"]);
  });

  it("formats JSON and picks fields as jq 1.7.1 does", () => {
    const sh = withJq();
    expect(sh.run(`jq . ${PKG}`).stdout).toBe(sh.run(`cat ${PKG}`).stdout);
    expect(sh.run(`jq .version ${PKG}; jq -r .version ${PKG}`).stdout).toBe(lines('"1.4.2"', "1.4.2"));
    expect(sh.run(`jq '.dependencies | keys' ${PKG}`).stdout).toBe(lines("[", '  "express",', '  "pg"', "]"));
    expect(sh.run(`jq -r '.dependencies | keys[]' ${PKG}; jq '.dependencies | length' ${PKG}; jq .nope ${PKG}; jq '.scripts.start' ${PKG}`).stdout).toBe(lines("express", "pg", "2", "null", '"node server.js"'));
    expect(sh.run(`echo '{"a":1,"b":[1,2,{"c":null}],"d":1.50,"e":"x"}' | jq .`).stdout).toBe(lines("{", '  "a": 1,', '  "b": [', "    1,", "    2,", "    {", '      "c": null', "    }", "  ],", '  "d": 1.50,', '  "e": "x"', "}"));
    expect(sh.run(`echo '[{"n":"a","p":3},{"n":"b","p":30}]' | jq '.[] | select(.p > 10) | .n'; echo '[{"n":"a","p":3},{"n":"b","p":30}]' | jq -c '.[]'`).stdout).toBe(lines('"b"', '{"n":"a","p":3}', '{"n":"b","p":30}'));
    expect(sh.run(`echo '[1,2]' | jq '.[5], .[-1]'; echo '{"a":[{"n":1},{"n":2}]}' | jq '.a[] | .n'; echo '{"a":1}' | jq 'keys[]'`).stdout).toBe(lines("null", "2", "1", "2", '"a"'));
    expect(sh.run(`jq '[.name, .version] | length' ${PKG}`).stdout).toBe("2\n");
  });

  it("names jq's errors and exit codes", () => {
    const sh = withJq();
    expect(outcome(sh.run("jq .version nope.json"))).toEqual(["", "jq: error: Could not open file nope.json: No such file or directory\n", 2]);
    expect(outcome(sh.run("echo 'not json' | jq ."))).toEqual(["", "jq: parse error: Invalid numeric literal at line 1, column 4\n", 5]);
    expect(outcome(sh.run(`echo '{"a":"t"}' | jq '.a.b'`))).toEqual(["", 'jq: error (at <stdin>:1): Cannot index string with string "b"\n', 5]);
    expect(outcome(sh.run(`echo '"s"' | jq '.[]'`))).toEqual(["", 'jq: error (at <stdin>:1): Cannot iterate over string ("s")\n', 5]);
    expect(outcome(sh.run("jq '.version |' /srv/shop-api/package.json"))).toEqual(["", "jq: error: syntax error, unexpected end of file (Unix shell quoting issues?) at <top-level>, line 1:\n.version |\njq: 1 compile error\n", 3]);
    const odd = sh.run(`jq 'nope' ${PKG}`);
    expect([odd.stderr, odd.exit, notes(odd).includes("This practice jq knows")]).toEqual(["jq: error: nope/0 is not defined at <top-level>, line 1:\nnope\njq: 1 compile error\n", 3, true]);
  });
});
