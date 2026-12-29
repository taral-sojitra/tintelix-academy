"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { getSqlLesson } from "@tintelix/content";
import type { Checked, Replay } from "@tintelix/sql";
import { getStore } from "../store";
import { Icon } from "../Icon";
import { changedNote } from "./changedNote";
import { SqlClient, workerClient } from "./client";
import { DatasetCard } from "./DatasetCard";
import { FeedbackCard } from "./FeedbackCard";
import { Md } from "./Md";
import { QueryEditor } from "./QueryEditor";
import { ReplayStage } from "./Replay";
import { Walkthrough } from "./Walkthrough";
import { ResultTable } from "./ResultTable";
import { runStatus } from "./status";

/** The task a ?task= link names (Practice's "Go to the lesson task"), or -1; the link is dropped once read. */
function takeTaskLink(tasks: { id: string }[]): number {
  const url = new URL(window.location.href);
  const id = url.searchParams.get("task");
  if (id === null) return -1;
  url.searchParams.delete("task");
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  return tasks.findIndex((t) => t.id === id);
}

/**
 * A SQL task lesson: explanation and tasks, the replay and editor, then feedback, result and dataset.
 * The worker does one thing at a time: a run pressed while it's busy or still starting waits its turn, and a
 * task switched to mid-run gets its replay once the run is done.
 */
export function SqlLessonView({ slug, makeClient = workerClient }: { slug: string; makeClient?: () => SqlClient }) {
  const lesson = getSqlLesson(slug)!;
  const prefKey = `sql-tasks:${lesson.id}`;
  // The walkthrough step reached, kept beside tasks progress: Practice offers the questions on it.
  const saveWalk = useCallback((i: number) => void getStore().saveWalkStep(lesson.id, i), [lesson.id]);
  const client = useRef<SqlClient | null>(null);
  /** The same client, as state, for the walkthrough: it fetches steps as soon as the worker exists. */
  const [walkClient, setWalkClient] = useState<SqlClient | null>(null);
  const [current, setCurrent] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [solved, setSolved] = useState<string[]>([]);
  const [ran, setRan] = useState<string[]>([]);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [replay, setReplay] = useState<Replay | null>(null);
  const [busy, setBusy] = useState(true);
  const [booted, setBooted] = useState(false);
  const [queued, setQueued] = useState(false);
  /** The task whose draft still needs replaying, after a switch. */
  const [owed, setOwed] = useState<string | null>(null);
  const [help, setHelp] = useState<{ hint: boolean; solution: boolean }>({ hint: false, solution: false });

  const task = lesson.tasks[current]!;
  const draft = drafts[task.id] ?? task.starter;
  const showing = useRef(task.id);
  showing.current = task.id;
  /** The learner has typed, run or picked: saved progress that arrives after that leaves them where they are. */
  const acted = useRef(false);
  const setDraft = useCallback(
    (sql: string) => {
      acted.current = true;
      setDrafts((d) => ({ ...d, [task.id]: sql }));
    },
    [task.id],
  );

  // One worker per page; replay the first task's starter so the stage isn't empty.
  useEffect(() => {
    const c = makeClient();
    c.setSetup?.(lesson.setup);
    c.setTransactions?.(lesson.transactions);
    client.current = c;
    setWalkClient(c);
    let live = true;
    const store = getStore();
    // A link to a task opens it, whatever saved progress would pick, as a learner's own pick does.
    const linked = takeTaskLink(lesson.tasks);
    if (linked >= 0) {
      acted.current = true;
      setCurrent(linked);
      requestAnimationFrame(() => document.getElementById("tasks")?.scrollIntoView?.({ block: "start" }));
    }
    void (async () => {
      const done = await store.getPref<string[]>(prefKey, []);
      if (!live) return;
      // Saved progress can arrive after the learner has already run or picked: merge it, and leave their place alone.
      setSolved((now) => [...new Set([...done, ...now])]);
      const first = Math.max(0, lesson.tasks.findIndex((t) => !done.includes(t.id)));
      // Checked again when the update is drawn: a click between now and then keeps the learner where they clicked.
      if (!acted.current) setCurrent((now) => (acted.current ? now : first));
      if (!(await store.getProgress(lesson.id))) void store.saveStep(lesson.id, 0, lesson.tasks.length);
      // The stage shows the first unsolved task's starter, or, if the learner stayed put, the task they stayed on.
      const stayed = acted.current ? lesson.tasks.find((x) => x.id === showing.current) : undefined;
      const t = lesson.tasks[linked] ?? stayed ?? lesson.tasks[first]!;
      const r = await c.replay(t.starter);
      if (!live) return;
      if (showing.current === t.id) setReplay(r);
      setBooted(true);
      setBusy(false);
    })();
    return () => {
      live = false;
      c.dispose();
    };
  }, [lesson, prefKey, makeClient]);

  const run = useCallback(async () => {
    const c = client.current;
    if (!c) return;
    if (busy || !booted) {
      setQueued(true);
      return;
    }
    acted.current = true;
    const id = task.id;
    const sql = draft;
    setBusy(true);
    const result = await c.check(task, sql);
    setRan((r) => (r.includes(id) ? r : [...r, id]));
    if (result.feedback.ok && !solved.includes(id)) {
      const next = [...solved, id];
      setSolved(next);
      const store = getStore();
      void store.setPref(prefKey, next);
      void store.saveStep(lesson.id, next.length - 1, lesson.tasks.length);
    }
    // Switched away while it ran: keep the progress, but don't show this task's result on another task.
    if (showing.current === id) {
      setChecked(result);
      setReplay(
        result.run.ok
          ? await c.replay(sql)
          : { supported: false, reason: "Your query didn't run, so there's nothing to replay. The message on the right says why." },
      );
    }
    setBusy(false);
  }, [booted, busy, draft, lesson, prefKey, solved, task]);

  // When the worker is free: a waiting run goes first, then a replay owed to a switched-to task.
  useEffect(() => {
    if (busy || !booted) return;
    if (queued) {
      setQueued(false);
      void run();
      return;
    }
    if (owed && owed === task.id) {
      setOwed(null);
      setBusy(true);
      void client.current!.replay(draft).then((r) => {
        if (showing.current === owed) setReplay(r);
        setBusy(false);
      });
    }
  }, [booted, busy, draft, owed, queued, run, task.id]);

  const pick = useCallback(
    (i: number) => {
      if (i === current) return;
      acted.current = true;
      setCurrent(i);
      setChecked(null);
      setQueued(false);
      setHelp({ hint: false, solution: false });
      setOwed(lesson.tasks[i]!.id);
    },
    [current, lesson],
  );

  const nextOpen = lesson.tasks.findIndex((t, i) => i > current && !solved.includes(t.id));
  const nextIndex = nextOpen >= 0 ? nextOpen : current + 1 < lesson.tasks.length ? current + 1 : -1;
  const result = checked?.run.ok ? checked.run : null;

  return (
    <>
      <Walkthrough lesson={lesson} client={walkClient} onStep={saveWalk} />
      <div className="sql-grid" id="tasks" tabIndex={-1}>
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
                  disabled={!ran.includes(task.id) && !solved.includes(task.id)}
                  title={!ran.includes(task.id) && !solved.includes(task.id) ? "Run the query once first" : undefined}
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
                    Put it in the editor
                  </button>
                </div>
              )}
            </div>
          </div>
          <ReplayStage replay={replay} waiting={booted ? undefined : "Starting Postgres in your browser…"} />
          <p className="sql-status" role="status">
            {runStatus(checked, busy, booted, queued)}
          </p>
          <QueryEditor value={draft} onChange={setDraft} onRun={() => void run()} />
          <div className="sql-runbar">
            <button type="button" className="btn primary" onClick={() => void run()} disabled={busy && booted}>
              <Icon name="play" />
              Run
            </button>
            <button type="button" className="btn ghost sm" onClick={() => setDraft(task.starter)} disabled={draft === task.starter}>
              <Icon name="replay" />
              Reset to the starter
            </button>
            <span className="hint">
              <kbd>Ctrl</kbd> + <kbd>Enter</kbd> runs
            </span>
          </div>
        </div>

        <div className="sql-check">
          <FeedbackCard
            feedback={checked?.feedback ?? null}
            onNext={nextIndex >= 0 ? () => pick(nextIndex) : undefined}
          />
          <section className="sql-result" aria-labelledby="result-title">
            <h3 id="result-title">Result</h3>
            {!checked ? (
              <p className="sql-more">Your result shows here after a run.</p>
            ) : !result ? (
              <p className="sql-more">No result: the query didn't run.</p>
            ) : result.result.columns.length ? (
              <ResultTable
                columns={result.result.columns}
                rows={result.result.rows}
                ranks={checked.feedback.ok || checked.feedback.kind !== "order" ? undefined : checked.feedback.shouldBe}
                caption="Your result"
              />
            ) : (
              <p className="sql-more">{changedNote(result.command, result.rowCount)}</p>
            )}
          </section>
          <DatasetCard />
          <div className="nav-btns">
            {nextIndex >= 0 ? (
              <button type="button" className="btn primary" onClick={() => pick(nextIndex)}>
                Next task
                <Icon name="arrowRight" />
              </button>
            ) : (
              <Link className="btn primary" href={`/sql/${slug}/cheatsheet`}>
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
