import type { ShellLesson, ShellStep } from "@tintelix/schema";
import type { Part } from "./args";
import type { Change } from "./fs";
import { createShell, explainLine, type RunResult, type Shell } from "./shell";

export type ShellStepRun = { kind: "none" } | { kind: "ran"; results: RunResult[]; shell: Shell; changes: Change[]; parts: Part[] };

/** Runs a walkthrough step's command lines, in order, on a fresh machine; the breakdown explains the last line. */
export function runShellStep(step: ShellStep, start?: ShellLesson["start"]): ShellStepRun {
  if (!step.commands) return { kind: "none" };
  const shell = createShell(start ?? {});
  const lines = step.commands.split("\n");
  const results: RunResult[] = [];
  let parts: Part[] = [];
  lines.forEach((line, i) => {
    if (i === lines.length - 1) parts = explainLine(shell, line);
    results.push(shell.run(line));
  });
  // The panels show the machine the step ends on: the server, when a step ends inside an ssh session.
  const on = shell.active();
  return { kind: "ran", results, shell: on, changes: [...on.fs.changes], parts };
}
