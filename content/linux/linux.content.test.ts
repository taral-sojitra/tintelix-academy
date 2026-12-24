import { checkShellTask, createShell, parseLine, runShellStep } from "@tintelix/shell";
import { ShellLesson } from "@tintelix/schema";
import { describe, expect, it } from "vitest";
import { getLinuxLesson, getSubject, lessonFacts, lessonSummaries, linuxLessons } from "../index";

/** The HLD's Linux plan: 20 lessons in 6 modules, in teaching order. */
const HLD_MODULES: [string, string[]][] = [
  ["Getting around", ["file-system", "ls-cd-pwd", "mkdir-touch", "cp-mv-rm", "reading-files"]],
  ["Permissions and users", ["users-groups", "chmod", "chown"]],
  ["Finding and combining", ["grep", "find", "pipes"]],
  ["Processes", ["processes", "signals", "systemd", "cron"]],
  ["Shell environment", ["environment", "bash-scripting", "packages"]],
  ["Remote and network", ["ssh", "network-tools"]],
];

describe("the Linux subject", () => {
  it("lists 20 lessons in six modules, in the HLD's order", () => {
    const linux = getSubject("linux")!;
    expect(linux.modules.map((m) => m.title)).toEqual(HLD_MODULES.map(([t]) => t));
    expect(lessonSummaries("linux").map((l) => l.slug)).toEqual(HLD_MODULES.flatMap(([, slugs]) => slugs));
    expect(linux.blurb).toBe("Files, permissions, processes and pipes, in a practice shell that runs in your browser.");
  });

  it("gives every lesson a hook title of 40 characters or fewer", () => {
    for (const l of lessonSummaries("linux")) {
      expect(l.title?.length ?? 0, l.slug).toBeGreaterThan(0);
      expect(l.title!.length, l.slug).toBeLessThanOrEqual(40);
    }
  });

  it("opens the written lessons, lesson 1 first", () => {
    const all = lessonSummaries("linux");
    expect(all[0]).toMatchObject({ id: "linux-file-system", order: 1, available: true, title: "One tree, starting at /", href: "/linux/file-system" });
    expect(all.filter((l) => l.available).map((l) => l.id)).toEqual(linuxLessons.map((l) => l.id));
  });

  it("has written all 20 lessons", () => {
    expect(linuxLessons.map((l) => l.slug)).toEqual(["file-system", "ls-cd-pwd", "mkdir-touch", "cp-mv-rm", "reading-files", "users-groups", "chmod", "chown", "grep", "find", "pipes", "processes", "signals", "systemd", "cron", "environment", "bash-scripting", "packages", "ssh", "network-tools"]);
  });

  it("doesn't claim other users can read ~/shop/.env, which /home/dev keeps them out of", () => {
    expect(createShell().run("sudo -u www-data cat /home/dev/shop/.env").exit).toBe(1);
    const step = getLinuxLesson("chmod")!.walk.find((s) => s.id === "read-mode")!;
    expect(step.body).not.toMatch(/may read it/);
  });

  it("accepts lesson 9's answers with -r added, as GNU grep prints them for one file (final review)", () => {
    const lesson = getLinuxLesson("grep")!;
    for (const task of lesson.tasks) {
      const sh = createShell();
      const withR = task.solution.replace(/^grep -/, "grep -r").replace(/^grep (?!-)/, "grep -r ");
      expect(checkShellTask(task, sh, sh.run(withR)), `${task.id}: ${withR}`).toEqual({ ok: true });
    }
  });

  it("describes find's -size and -mtime rounding the way find counts (final review)", () => {
    const find = getLinuxLesson("find")!;
    const small = createShell().run("find ~/shop -type f -size -1024c").stdout.trim().split("\n").map((p) => p.split("/").pop()!);
    const option = find.walk.find((s) => s.id === "rounding")!.predict!.options[1]!;
    for (const name of small) expect(option, `the files under 1 KiB include ${name}`).toContain(name);
    expect(find.walk.find((s) => s.id === "by-age")!.body).toMatch(/`\+7`[^.]*eight/);
    expect(JSON.stringify(find.cheatsheet)).not.toMatch(/over a week/);
  });

  it("builds on earlier Linux lessons, or on lessons that exist in other subjects", () => {
    const order = lessonSummaries("linux").map((l) => l.id);
    const elsewhere = new Set([...lessonSummaries("networks"), ...lessonSummaries("apis")].map((l) => l.id));
    for (const stub of getSubject("linux")!.modules.flatMap((m) => m.lessons)) {
      for (const b of stub.buildsOn) {
        if (b.startsWith("linux-")) expect(order.indexOf(b), `${stub.id} builds on ${b}`).toBeLessThan(order.indexOf(stub.id));
        else expect(elsewhere.has(b), `${stub.id} builds on ${b}`).toBe(true);
      }
    }
    expect(getSubject("linux")!.modules[5]!.lessons.map((l) => l.buildsOn)).toEqual([["linux-users-groups", "net-tls"], ["net-ports-sockets", "net-latency", "api-request-and-response"]]);
  });

  it("finds a lesson by slug and counts its tasks", () => {
    expect(getLinuxLesson("file-system")?.id).toBe("linux-file-system");
    expect(getLinuxLesson("nope")).toBeUndefined();
    expect(lessonFacts("linux", "file-system")).toMatchObject({ title: "One tree, starting at /", unit: "task", steps: 4 });
  });
});

describe("tasks that hold the lesson's point", () => {
  const solve = (slug: string, id: string, line: string) => {
    const lesson = getLinuxLesson(slug)!;
    const task = lesson.tasks.find((t) => t.id === id)!;
    const sh = createShell(lesson.start ?? {});
    return checkShellTask(task, sh, sh.run(line), lesson.start).ok;
  };

  it("no-boot rejects stopping the API, which the prompt says not to do (final review)", () => {
    expect(solve("systemd", "no-boot", "sudo systemctl disable shop-api")).toBe(true);
    expect(solve("systemd", "no-boot", "sudo systemctl disable --now shop-api")).toBe(false);
  });

  it("stop-worker wants KILL and quit-nginx accepts nginx's graceful QUIT (final review)", () => {
    expect(solve("signals", "stop-worker", "sudo kill 703")).toBe(false);
    expect(solve("signals", "stop-worker", "sudo kill -KILL 703")).toBe(true);
    expect(solve("signals", "quit-nginx", "sudo kill -QUIT 701")).toBe(true);
  });
});

describe.each(linuxLessons.map((l) => [l.slug, l] as const))("lesson %s", (_slug, lesson) => {
  const stub = getSubject("linux")!.modules.flatMap((m) => m.lessons).find((s) => s.id === lesson.id)!;

  it("is a valid lesson that matches its listing", () => {
    const parsed = ShellLesson.safeParse(lesson);
    expect(parsed.success ? [] : parsed.error.issues.map((i) => i.message)).toEqual([]);
    expect([lesson.slug, lesson.topic, lesson.title, lesson.buildsOn]).toEqual([stub.slug, stub.topic, stub.title, stub.buildsOn]);
  });

  it.each(lesson.walk.map((s) => [s.id, s] as const))("step %s says what the shell does", (_id, step) => {
    const run = runShellStep(step, lesson.start);
    if (step.tag === "concept") return expect(run.kind).toBe("none");
    if (run.kind !== "ran") throw new Error("the step didn't run");
    const last = run.results.at(-1)!;
    const e = step.expect ?? {};
    if (e.exit !== undefined) expect(last.exit).toBe(e.exit);
    if (e.stdout !== undefined) expect(last.stdout).toBe(e.stdout);
    for (const phrase of e.contains ?? []) expect(last.stdout + last.stderr).toContain(phrase);
    if (e.cwd !== undefined) expect(last.cwd).toBe(e.cwd);
    expect(step.expect, "every command step makes a claim").toBeDefined();
  });

  it("never shows a prediction's answer in the step's own commands", () => {
    for (const s of lesson.walk.filter((x) => x.predict)) expect(s.commands ?? "", s.id).not.toContain(s.predict!.options[s.predict!.answer]!);
  });

  it.each(lesson.tasks.map((t) => [t.id, t] as const))("task %s: the solution still works after the starter, as Put it in the terminal runs it", (_id, task) => {
    const sh = createShell(lesson.start ?? {});
    sh.run(task.starter);
    expect(checkShellTask(task, sh, sh.run(task.solution), lesson.start)).toEqual({ ok: true });
  });

  it("doesn't count a files task solved just because a root shell is open", () => {
    for (const task of lesson.tasks.filter((t) => t.check === "files")) {
      const sh = createShell(lesson.start ?? {});
      expect(checkShellTask(task, sh, sh.run("sudo -i"), lesson.start).ok, task.id).toBe(false);
    }
  });

  it("accepts an output task's answer written with a relative path from the folder it reads", () => {
    // A command ssh runs reads the server's files from the server's home, wherever the laptop's shell is.
    for (const task of lesson.tasks.filter((t) => t.check === "output" && t.solution.includes("~/shop/data") && !t.solution.startsWith("ssh "))) {
      const sh = createShell(lesson.start ?? {});
      sh.run("cd ~/shop/data");
      const relative = task.solution.replace(/~\/shop\/data\/?/g, "").trimEnd();
      expect(checkShellTask(task, sh, sh.run(relative), lesson.start), `${task.id}: ${relative}`).toEqual({ ok: true });
    }
  });

  it("accepts an output task's answer that spells ~/ paths from the home folder", () => {
    for (const task of lesson.tasks.filter((t) => t.check === "output" && t.solution.includes("~/"))) {
      const sh = createShell(lesson.start ?? {});
      sh.run("cd ~");
      const relative = task.solution.replace(/~\//g, "");
      expect(checkShellTask(task, sh, sh.run(relative), lesson.start), `${task.id}: ${relative}`).toEqual({ ok: true });
    }
  });

  it.each(lesson.tasks.map((t) => [t.id, t] as const))("task %s: the starter runs and fails, the solution passes, no walk step passes", (_id, task) => {
    expect(parseLine(task.starter).ok).toBe(true);
    const fresh = () => createShell(lesson.start ?? {});
    const starter = fresh();
    expect(checkShellTask(task, starter, starter.run(task.starter), lesson.start).ok, "the starter passes").toBe(false);
    const solved = fresh();
    expect(checkShellTask(task, solved, solved.run(task.solution), lesson.start)).toEqual({ ok: true });
    for (const step of lesson.walk) {
      const run = runShellStep(step, lesson.start);
      if (run.kind !== "ran") continue;
      expect(checkShellTask(task, run.shell, run.results.at(-1)!, lesson.start).ok, `walk step ${step.id} passes the task`).toBe(false);
    }
  });
});
