"use client";

import { useRef, useState } from "react";
import { checkShellTask, createShell, treeView, type RunResult, type Shell, type ShellFeedback } from "@tintelix/shell";
import { Icon } from "../Icon";
import { FileView } from "../shell/FileView";
import { ShellFeedbackCard } from "../shell/ShellFeedbackCard";
import { Terminal } from "../shell/Terminal";
import { Md } from "../sql/Md";
import type { LinuxTaskContent } from "./data";
import type { CardResult } from "./QuestionCard";
import { TaskHelp, TaskVerdict, useTaskCardFocus } from "./TaskParts";

/** The card's machine and what has happened on it since the card opened or was started over. */
interface Machine {
  shell: Shell;
  entries: RunResult[];
  feedback: ShellFeedback | null;
  /** The command that isn't finished yet (the > prompt, or a program's question): the answer recorded when it's done. */
  typed: string;
}

/**
 * A Linux task to solve again, in a machine of its own built from the lesson's start state. Each whole command is
 * checked the way the lesson checks it, and commands build on each other (cd, then pwd), as they do in the lesson.
 * The first that solves the task marks the card right; Show the solution (after asking) marks it wrong. Wrong
 * commands, the hint and Ctrl+C don't count.
 */
export function LinuxTaskCard({ content, result, onResult }: { content: LinuxTaskContent; result: CardResult | null; onResult: (correct: boolean, answer: string) => void }) {
  const { task, start } = content;
  const fresh = (): Machine => ({ shell: createShell(start ?? {}), entries: [], feedback: null, typed: "" });
  const [machine, setMachine] = useState(fresh);
  const [draft, setDraft] = useState(task.starter);
  const [, setTick] = useState(0);
  const redraw = () => setTick((n) => n + 1);
  const marked = useRef(result !== null);
  marked.current = marked.current || result !== null;
  const { root, verdict, mounted } = useTaskCardFocus(result);

  const submit = (line: string) => {
    const m = machine;
    // A line at the > prompt joins the command before it. A line answering a program's question finishes that
    // command, and the answer kept is the command alone: an answer can be a secret, like a passphrase.
    const before = m.shell.waiting();
    const whole = before === "more" ? `${m.typed}\n${line}` : before === "answer" ? m.typed : line;
    const ran = m.shell.run(line);
    m.typed = ran.waiting ? whole : "";
    m.entries = ran.clear ? [] : [...m.entries, ran];
    // Checked once the command is whole, as the lesson does: not while the > prompt waits for more, or a program for
    // its answer.
    if (line.trim() && !ran.waiting) {
      m.feedback = checkShellTask(task, m.shell, ran, start);
      if (m.feedback.ok && !marked.current && mounted.current) {
        marked.current = true;
        onResult(true, whole);
      }
    }
    redraw();
  };

  const interrupt = () => {
    // The shell knows whether it's waiting, even after Ctrl+L cleared the screen.
    if (!machine.shell.waiting()) return;
    machine.typed = "";
    machine.entries = [...machine.entries, machine.shell.cancelInput()];
    redraw();
  };

  const eof = () => {
    machine.typed = "";
    machine.entries = [...machine.entries, machine.shell.eof()];
    redraw();
  };

  const startOver = () => {
    setMachine(fresh());
    setDraft(task.starter);
  };

  const giveUp = () => {
    // A command left half typed (an open quote, a question) would swallow the solution: clear it first.
    if (machine.shell.waiting()) interrupt();
    setDraft(task.solution);
    if (marked.current) return;
    marked.current = true;
    onResult(false, task.solution);
  };

  const status = !machine.feedback ? "Ready: press Enter to run the command at the prompt." : machine.feedback.ok ? "That command solves the task." : "Not solved yet: the feedback below says why.";
  const box = machine.shell.active();

  return (
    <article ref={root} tabIndex={-1} className={`px-card px-task${result ? (result.correct ? " right" : " wrong") : ""}`} aria-label="Task card">
      <p className="eyebrow">Task · {content.title}</p>
      <div className="px-prompt">
        <Md text={task.prompt} />
      </div>
      <TaskHelp hint={task.hint} marked={result !== null} onGiveUp={giveUp} />
      <p className="sql-status" role="status">
        {status}
      </p>
      <Terminal
        entries={machine.entries}
        prompt={machine.shell.prompt()}
        value={draft}
        onChange={setDraft}
        onSubmit={submit}
        onClear={() => ((machine.entries = []), redraw())}
        onInterrupt={interrupt}
        onEof={eof}
        label="Command"
      />
      <div className="sql-runbar">
        <button type="button" className="btn ghost sm" onClick={startOver}>
          <Icon name="replay" />
          Start this task over
        </button>
        <span className="hint">
          <kbd>Enter</kbd> runs · <kbd>↑</kbd> earlier commands
        </span>
      </div>
      <ShellFeedbackCard feedback={machine.feedback} />
      <details className="px-files">
        <summary>Files</summary>
        <div className="px-files-view">
          <FileView rows={treeView(box, box.fs.changes)} />
        </div>
      </details>
      {result && <TaskVerdict result={result} solution={task.solution} verdict={verdict} />}
    </article>
  );
}
