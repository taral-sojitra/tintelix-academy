import { describe, expect, it } from "vitest";
import { runShellStep } from "./walk";

describe("runShellStep", () => {
  it("runs nothing for a concept step", () => {
    expect(runShellStep({ id: "c", tag: "concept", title: "t", body: "b", summary: "s" })).toEqual({ kind: "none" });
  });

  it("runs each line on a fresh machine and explains the last one", () => {
    const run = runShellStep({ id: "p", tag: "pattern", title: "t", body: "b", commands: "cd /var\nls log", summary: "s" });
    if (run.kind !== "ran") throw new Error("ran");
    expect(run.results.map((r) => r.line)).toEqual(["cd /var", "ls log"]);
    expect(run.results.at(-1)!.cwd).toBe("/var");
    expect(run.parts.map((p) => p.text)).toEqual(["ls", "log"]);
    expect(run.parts[1]!.note).toBe("a relative path: it starts in /var");
    expect(run.shell.cwd).toBe("/var");
  });

  it("starts where the lesson says", () => {
    const run = runShellStep({ id: "p", tag: "command", title: "t", body: "b", commands: "pwd", summary: "s" }, { cwd: "/tmp" });
    expect(run.kind === "ran" && run.results[0]!.stdout).toBe("/tmp\n");
  });
});

describe("runShellStep on the laptop", () => {
  it("returns the machine the step ends on, and explains a line on the machine it runs on", () => {
    const run = runShellStep({ id: "s", tag: "command", title: "t", body: "b", commands: "ssh shop-server\nls shop", summary: "s" }, { machine: "laptop" });
    if (run.kind !== "ran") throw new Error("ran");
    expect(run.shell.machine).toBe("server");
    expect(run.results.at(-1)!.stdout).toBe("README.md  data  scripts\n");
    expect(run.parts[1]!.note).toBe("a relative path: it starts in /home/dev");
    const back = runShellStep({ id: "s", tag: "command", title: "t", body: "b", commands: "ssh shop-server\nexit\nls", summary: "s" }, { machine: "laptop" });
    if (back.kind !== "ran") throw new Error("ran");
    expect(back.shell.machine).toBe("laptop");
  });
});
