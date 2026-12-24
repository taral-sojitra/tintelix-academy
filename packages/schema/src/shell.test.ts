import { describe, expect, it } from "vitest";
import { ShellLesson, ShellTask, type ShellStep } from "./shell";

const steps = (): ShellStep[] => [
  { id: "tree", tag: "concept", title: "One tree", body: "Everything hangs from /.", summary: "The file view." },
  { id: "root", tag: "command", title: "Look at the root", body: "List /.", commands: "ls /", expect: { exit: 0 }, summary: "18 folders." },
  { id: "here", tag: "command", title: "Where you start", body: "Home.", commands: "pwd", expect: { stdout: "/home/dev\n" }, summary: "/home/dev." },
  { id: "logs", tag: "predict", title: "Logs", body: "Guess.", commands: "ls /var/log/shop", expect: { exit: 0 }, predict: { ask: "Where?", options: ["/etc", "/var/log/shop"], answer: 1, why: "Logs live in /var/log." }, summary: "Two logs." },
  { id: "private", tag: "watch-out", title: "Root's home", body: "Private.", commands: "ls /root", expect: { exit: 2 }, summary: "Denied." },
  { id: "paths", tag: "pattern", title: "Relative paths", body: "Two kinds.", commands: "cd /var\nls log", expect: { cwd: "/var" }, summary: "Relative." },
];

const lesson = (over: Record<string, unknown> = {}) => ({
  id: "linux-example",
  home: "linux",
  slug: "example",
  topic: "Example",
  title: "A hook",
  promise: "You will see it.",
  minutes: 8,
  level: 1,
  buildsOn: [],
  syntax: { code: "ls /", notes: [] },
  mistake: "None.",
  tasks: Array.from({ length: 3 }, (_, i) => ({ id: `t${i}`, prompt: "Do it.", starter: "ls", hint: "Hint.", solution: "ls /", check: "output" })),
  cheatsheet: [{ heading: "H", text: ["T"] }],
  walk: steps(),
  ...over,
});
const problems = (over: Record<string, unknown>) => {
  const r = ShellLesson.safeParse(lesson(over));
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe("ShellLesson", () => {
  it("accepts a well-formed lesson, with an optional start", () => {
    expect(ShellLesson.safeParse(lesson()).success).toBe(true);
    expect(ShellLesson.safeParse(lesson({ start: { cwd: "/tmp", user: "root" } })).success).toBe(true);
    expect(ShellLesson.safeParse(lesson({ start: { machine: "laptop" } })).success).toBe(true);
    expect(ShellLesson.safeParse(lesson({ start: { machine: "mars" } })).success).toBe(false);
  });

  it("needs a predict and a watch-out step, and 6 to 12 steps", () => {
    expect(problems({ walk: steps().filter((s) => s.tag !== "predict") })).toContain("a walk needs a predict step");
    expect(problems({ walk: steps().filter((s) => s.tag !== "watch-out") })).toContain("a walk needs a watch-out step");
    expect(problems({ walk: steps().slice(0, 5) })).toContain("a walk has 6 to 12 steps");
  });

  it("keeps commands off concept steps and on every other step", () => {
    const walk = steps();
    walk[0] = { ...walk[0]!, commands: "ls" };
    walk[1] = { ...walk[1]!, commands: undefined };
    const p = problems({ walk });
    expect(p).toContain("step tree: a concept step has no commands");
    expect(p).toContain("step root: a command step needs commands");
  });

  it("checks predictions, ids and titles", () => {
    const walk = steps();
    walk[3] = { ...walk[3]!, predict: { ask: "?", options: ["a", "b"], answer: 2, why: "w" } };
    walk[4] = { ...walk[4]!, id: "root" };
    walk[5] = { ...walk[5]!, title: "x".repeat(61) };
    const p = problems({ walk });
    expect(p).toContain("step logs: the answer must be one of the options");
    expect(p).toContain("step id root is used twice");
    expect(p).toContain("step paths: keep the title to 60 characters");
    expect(problems({ tasks: [...lesson().tasks.slice(0, 2), { ...lesson().tasks[0]!, id: "t0" }] })).toContain("task id t0 is used twice");
  });

  it("limits the hook title to 40 characters and the id to linux-", () => {
    expect(ShellLesson.safeParse(lesson({ title: "x".repeat(41) })).success).toBe(false);
    expect(ShellLesson.safeParse(lesson({ id: "api-example" })).success).toBe(false);
  });
});

describe("ShellTask", () => {
  const task = { id: "t", prompt: "p", starter: "ls", hint: "h", solution: "ls /", check: "output" };
  it("checks processes and services without paths", () => {
    expect(ShellTask.safeParse({ ...task, check: "processes" }).success).toBe(true);
    expect(ShellTask.safeParse({ ...task, check: "processes", paths: ["~/a"] }).success).toBe(false);
  });

  it("requires variables for environment tasks and paths plus probes for script tasks (PR 6)", () => {
    expect(ShellTask.safeParse({ ...task, check: "environment", variables: ["SHOP_ENV"] }).success).toBe(true);
    expect(ShellTask.safeParse({ ...task, check: "environment" }).success).toBe(false);
    expect(ShellTask.safeParse({ ...task, variables: ["SHOP_ENV"] }).success).toBe(false);
    expect(ShellTask.safeParse({ ...task, check: "script", paths: ["~/greet.sh"], probes: ["~/greet.sh Ada"] }).success).toBe(true);
    expect(ShellTask.safeParse({ ...task, check: "script", paths: ["~/greet.sh"] }).success).toBe(false);
    expect(ShellTask.safeParse({ ...task, check: "script", probes: ["~/greet.sh"] }).success).toBe(false);
    expect(ShellTask.safeParse({ ...task, check: "files", paths: ["~/a"], probes: ["x"] }).success).toBe(false);
  });

  it("takes paths exactly when it checks files", () => {
    expect(ShellTask.safeParse(task).success).toBe(true);
    expect(ShellTask.safeParse({ ...task, check: "files" }).success).toBe(false);
    expect(ShellTask.safeParse({ ...task, check: "files", paths: ["~/a"] }).success).toBe(true);
    expect(ShellTask.safeParse({ ...task, paths: ["~/a"] }).success).toBe(false);
  });

  it("keeps starter and solution to one line", () => {
    expect(ShellTask.safeParse({ ...task, solution: "cd /\nls" }).success).toBe(false);
    expect(ShellTask.safeParse({ ...task, check: "folder" }).success).toBe(true);
  });
});
