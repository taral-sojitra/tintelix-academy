"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { checkShellTask, createShell, explainLine, treeView, type Part, type RunResult, type Shell, type ShellFeedback } from "@tintelix/shell";
import { getLinuxLesson } from "@tintelix/content";
import { getStore } from "../store";
import { showTasks, takeTaskLink } from "../taskLink";
import { Icon } from "../Icon";
import { Md } from "../sql/Md";
import { Breakdown } from "./Breakdown";
import { FileView } from "./FileView";
import { ShellFeedbackCard } from "./ShellFeedbackCard";
import { ShellWalkthrough } from "./ShellWalkthrough";
import { Terminal } from "./Terminal";

/** One task's machine and what has happened on it since the task opened or was reset. */
interface Session {
  shell: Shell;
  entries: RunResult[];
  last: RunResult | null;
  parts: Part[];
  feedback: ShellFeedback | null;
  /** The lines typed so far of a command that isn't finished (the > prompt), for its breakdown once it is. */
  typed: string;
}

/**
 * A Linux task lesson: the walkthrough, then the tasks, each with its own practice terminal, checked after every
 * command against a machine that ran the solution, with the files and the last command's parts beside it.
 */
export function ShellLessonView({ slug }: { slug: string }) {
  const lesson = getLinuxLesson(slug)!;
  const prefKey = `linux-tasks:${lesson.id}`;
  // The walkthrough step reached, kept beside tasks progress: Practice offers the questions on it.
  const saveWalk = useCallback((i: number) => void getStore().saveWalkStep(lesson.id, i), [lesson.id]);
  const fresh = useCallback((): Session => ({ shell: createShell(lesson.start ?? {}), entries: [], last: null, parts: [], feedback: null, typed: "" }), [lesson]);
  const sessions = useRef(new Map<string, Session>());
  const [, setTick] = useState(0);
  const [current, setCurrent] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [solved, setSolved] = useState<string[]>([]);
  const [help, setHelp] = useState<{ hint: boolean; solution: boolean }>({ hint: false, solution: false });
  const acted = useRef(false);

  const task = lesson.tasks[current]!;
  if (!sessions.current.has(task.id)) sessions.current.set(task.id, fresh());
  const session = sessions.current.get(task.id)!;
  const draft = drafts[task.id] ?? task.starter;
  // Typing counts as starting: saved progress that arrives later mustn't move the learner off this task.
  const setDraft = useCallback(
    (text: string) => {
      acted.current = true;
      setDrafts((d) => ({ ...d, [task.id]: text }));
    },
    [task.id],
  );
  const redraw = () => setTick((n) => n + 1);

  useEffect(() => {
    let live = true;
    const store = getStore();
    // A link to a task opens it, whatever saved progress would pick, as a learner's own pick does.
    const linked = takeTaskLink(lesson.tasks);
    if (linked >= 0) {
      acted.current = true;
      setCurrent(linked);
      showTasks();
    }
    void (async () => {
      const done = await store.getPref<string[]>(prefKey, []);
      if (!live) return;
      // Saved progress can arrive after the learner has already typed: merge it, and leave their place alone.
      setSolved((now) => [...new Set([...done, ...now])]);
      // Keep this after setSolved: with an update already queued, React runs this updater when it draws, not now.
      // Checked again when the update is drawn: typing between now and then keeps the learner where they typed.
      const saved = Math.max(0, lesson.tasks.findIndex((t) => !done.includes(t.id)));
      if (!acted.current) setCurrent((now) => (acted.current ? now : saved));
      if (!(await store.getProgress(lesson.id))) void store.saveStep(lesson.id, 0, lesson.tasks.length);
    })();
    return () => {
      live = false;
    };
  }, [lesson, prefKey]);

  const submit = (line: string) => {
    acted.current = true;
    const s = sessions.current.get(task.id)!;
    // A line typed at the > prompt joins the lines before it, and the breakdown covers them together; an answer to a
    // program's question gets none.
    const before = s.shell.waiting();
    const whole = before === "more" ? `${s.typed}\n${line}` : line;
    if (before !== "answer" && whole.trim()) s.parts = explainLine(s.shell, whole);
    const result = s.shell.run(line);
    s.typed = result.waiting === "more" ? whole : "";
    s.entries = result.clear ? [] : [...s.entries, result];
    // Checked once the command is whole: not while the > prompt waits for more, or a program for its answer.
    if (line.trim() && !result.waiting) {
      s.last = result;
      s.feedback = checkShellTask(task, s.shell, result, lesson.start);
      if (s.feedback.ok && !solved.includes(task.id)) {
        setSolved((now) => {
          const next = now.includes(task.id) ? now : [...now, task.id];
          const store = getStore();
          void store.setPref(prefKey, next);
          void store.saveStep(lesson.id, next.length - 1, lesson.tasks.length);
          return next;
        });
      }
    }
    redraw();
  };

  const interrupt = () => {
    const s = sessions.current.get(task.id)!;
    // The shell knows whether it's waiting, even after Ctrl+L cleared the screen.
    if (!s.shell.waiting()) return;
    s.typed = "";
    s.entries = [...s.entries, s.shell.cancelInput()];
    redraw();
  };

  const eof = () => {
    const s = sessions.current.get(task.id)!;
    s.typed = "";
    const result = s.shell.eof();
    s.entries = [...s.entries, result];
    redraw();
  };

  const reset = () => {
    sessions.current.set(task.id, fresh());
    setDraft(task.starter);
    redraw();
  };

  const pick = (i: number) => {
    if (i === current) return;
    acted.current = true;
    setCurrent(i);
    setHelp({ hint: false, solution: false });
  };

  const nextOpen = lesson.tasks.findIndex((t, i) => i > current && !solved.includes(t.id));
  const nextIndex = nextOpen >= 0 ? nextOpen : current + 1 < lesson.tasks.length ? current + 1 : -1;
  const tried = !!session.last || solved.includes(task.id);
  const status = !session.feedback ? "Ready: press Enter to run the command at the prompt." : session.feedback.ok ? "That command solves the task." : "Not solved yet: the card beside the terminal says why.";

  return (
    <>
      <ShellWalkthrough lesson={lesson} onStep={saveWalk} />
      <div className="sql-grid api-grid shell-grid" id="tasks" tabIndex={-1}>
        <div className="sql-learn">
          <div className="sql-intro">
            <section className="sql-syntax" aria-labelledby="syntax-title">
              <h3 id="syntax-title" className="eyebrow">
                Syntax
              </h3>
              <pre>
                <code>{lesson.syntax.code}</code>
              </pre>
              <ul>
                {lesson.syntax.notes.map((n, i) => (
                  <li key={i}>
                    <Md text={n} />
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <div className="sql-taskside">
            <section className="sql-tasks" aria-labelledby="tasks-title">
              <h3 id="tasks-title">
                Tasks
                <small>
                  {solved.length} of {lesson.tasks.length} solved
                </small>
              </h3>
              <ol>
                {lesson.tasks.map((t, i) => {
                  const done = solved.includes(t.id);
                  return (
                    <li key={t.id} className={`${i === current ? "cur" : ""}${done ? " done" : ""}`}>
                      <button type="button" onClick={() => pick(i)} aria-current={i === current ? "step" : undefined}>
                        <span className="tk-no" aria-label={done ? "Solved" : undefined}>
                          {done ? <Icon name="check" /> : i + 1}
                        </span>
                        <span className="tk-text">
                          <Md text={t.prompt} />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
            <aside className="note n-watch">
              <Icon name="alert" />
              <div>
                <span className="eyebrow">Common mistake</span>
                <Md text={lesson.mistake} />
              </div>
            </aside>
          </div>
        </div>

        <div className="sql-work">
          <div className="sql-now">
            <span className="eyebrow">
              Task {current + 1} of {lesson.tasks.length}
            </span>
            <p>
              <Md text={task.prompt} />
            </p>
            <div className="tk-help">
              <div className="tk-btns">
                <button type="button" className="btn sm" aria-expanded={help.hint} onClick={() => setHelp((h) => ({ ...h, hint: !h.hint }))}>
                  <Icon name="bulb" />
                  Hint
                </button>
                <button
                  type="button"
                  className="btn sm"
                  aria-expanded={help.solution}
                  disabled={!tried}
                  title={tried ? undefined : "Run a command once first"}
                  onClick={() => setHelp((h) => ({ ...h, solution: !h.solution }))}
                >
                  <Icon name="sheet" />
                  Show solution
                </button>
              </div>
              {help.hint && (
                <p className="tk-hint">
                  <Md text={task.hint} />
                </p>
              )}
              {help.solution && (
                <div className="tk-sol">
                  <pre>
                    <code>{task.solution}</code>
                  </pre>
                  <button type="button" className="btn sm" onClick={() => setDraft(task.solution)}>
                    Put it in the terminal
                  </button>
                </div>
              )}
            </div>
          </div>
          <p className="sql-status" role="status">
            {status}
          </p>
          <Terminal key={task.id} entries={session.entries} prompt={session.shell.prompt()} value={draft} onChange={setDraft} onSubmit={submit} onClear={() => ((session.entries = []), redraw())} onInterrupt={interrupt} onEof={eof} label="Command" />
          <div className="sql-runbar">
            <button type="button" className="btn ghost sm" onClick={reset}>
              <Icon name="replay" />
              Start this task over
            </button>
            <span className="hint">
              <kbd>Enter</kbd> runs · <kbd>↑</kbd> earlier commands · <kbd>Ctrl</kbd> + <kbd>L</kbd> clears
            </span>
          </div>
        </div>

        <div className="sql-check">
          <ShellFeedbackCard feedback={session.feedback} onNext={nextIndex >= 0 ? () => pick(nextIndex) : undefined} />
          <section className="sql-result shell-files" aria-labelledby="files-title" tabIndex={0}>
            <h3 id="files-title">Files</h3>
            <FileView rows={treeView(session.shell.active(), session.shell.active().fs.changes)} />
          </section>
          <section className="sql-dataset" aria-labelledby="bd-title">
            <h3 id="bd-title">Breakdown</h3>
            <Breakdown parts={session.parts} />
          </section>
          <div className="nav-btns">
            {nextIndex >= 0 ? (
              <button type="button" className="btn primary" onClick={() => pick(nextIndex)}>
                Next task
                <Icon name="arrowRight" />
              </button>
            ) : (
              <Link className="btn primary" href={`/linux/${slug}/cheatsheet`}>
                Open the cheatsheet
                <Icon name="sheet" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
