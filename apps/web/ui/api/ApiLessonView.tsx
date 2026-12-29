"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { checkApiTask, type ApiChecked } from "@tintelix/api";
import { getApiLesson } from "@tintelix/content";
import { getStore } from "../store";
import { showTasks, takeTaskLink } from "../taskLink";
import { Icon } from "../Icon";
import { Md } from "../sql/Md";
import { QueryEditor } from "../sql/QueryEditor";
import { ApiFeedbackCard } from "./ApiFeedbackCard";
import { ApiReference } from "./ApiReference";
import { ApiWalkthrough } from "./ApiWalkthrough";
import { ExchangeList } from "./ExchangeView";
import { openSandbox, type Sandbox } from "./sandbox";

function status(box: Sandbox | null, busy: boolean, checked: ApiChecked | null, failed: boolean): string {
  if (!box) return "Starting the practice API…";
  if (busy) return "Sending…";
  if (failed) return "Something went wrong checking that request. Try again.";
  if (!checked) return "Ready to send.";
  return checked.feedback.ok ? "The reply matches: task solved." : checked.exchanges.length ? "Sent. The reply isn't the one the task wants yet." : "Nothing was sent.";
}

/**
 * An API task lesson: the walkthrough, then the tasks, the request editor and the reply, with feedback beside it.
 * Requests go through the practice API's service worker when it's in control, and are answered in the page when not.
 */
export function ApiLessonView({ slug, open = openSandbox }: { slug: string; open?: () => Promise<Sandbox> }) {
  const lesson = getApiLesson(slug)!;
  const prefKey = `api-tasks:${lesson.id}`;
  const [box, setBox] = useState<Sandbox | null>(null);
  const [current, setCurrent] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [solved, setSolved] = useState<string[]>([]);
  const [ran, setRan] = useState<string[]>([]);
  const [checked, setChecked] = useState<ApiChecked | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [help, setHelp] = useState<{ hint: boolean; solution: boolean }>({ hint: false, solution: false });

  const task = lesson.tasks[current]!;
  const draft = drafts[task.id] ?? task.starter;
  const showing = useRef(task.id);
  const acted = useRef(false);
  showing.current = task.id;
  // Typing is acting too: saved progress that arrives after the learner has started leaves them on this task.
  const setDraft = useCallback(
    (text: string) => {
      acted.current = true;
      setDrafts((d) => ({ ...d, [task.id]: text }));
    },
    [task.id],
  );

  useEffect(() => {
    let live = true;
    let opened: Sandbox | null = null;
    void open().then((s) => {
      opened = s;
      if (live) setBox(s);
      else s.dispose();
    });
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
      // Saved progress can arrive after the learner has already sent or picked: merge it, and leave their place alone.
      setSolved((now) => [...new Set([...done, ...now])]);
      // Keep this after setSolved: with an update already queued, React runs this updater when it draws, not now.
      // Checked again when the update is drawn: a click between now and then keeps the learner where they clicked.
      const saved = Math.max(0, lesson.tasks.findIndex((t) => !done.includes(t.id)));
      if (!acted.current) setCurrent((now) => (acted.current ? now : saved));
      if (!(await store.getProgress(lesson.id))) void store.saveStep(lesson.id, 0, lesson.tasks.length);
    })();
    return () => {
      live = false;
      opened?.dispose();
    };
  }, [lesson, prefKey, open]);

  // The walkthrough step reached, kept beside tasks progress: Practice offers the questions on it.
  const saveWalk = useCallback((i: number) => void getStore().saveWalkStep(lesson.id, i), [lesson.id]);

  const run = useCallback(async () => {
    if (!box || busy) return;
    acted.current = true;
    const id = task.id;
    setBusy(true);
    setFailed(false);
    try {
      const result = await checkApiTask(task, draft, box.send, lesson.shop);
      setRan((r) => (r.includes(id) ? r : [...r, id]));
      if (result.feedback.ok && !solved.includes(id)) {
        setSolved((now) => {
          const next = now.includes(id) ? now : [...now, id];
          const store = getStore();
          void store.setPref(prefKey, next);
          void store.saveStep(lesson.id, next.length - 1, lesson.tasks.length);
          return next;
        });
      }
      // Switched away while it ran: keep the progress, but don't show this task's result on another task.
      if (showing.current === id) setChecked(result);
    } catch {
      if (showing.current === id) setFailed(true);
    } finally {
      setBusy(false);
    }
  }, [box, busy, draft, lesson, prefKey, solved, task]);

  const pick = useCallback(
    (i: number) => {
      if (i === current) return;
      acted.current = true;
      setCurrent(i);
      setChecked(null);
      setFailed(false);
      setHelp({ hint: false, solution: false });
    },
    [current],
  );

  const nextOpen = lesson.tasks.findIndex((t, i) => i > current && !solved.includes(t.id));
  const nextIndex = nextOpen >= 0 ? nextOpen : current + 1 < lesson.tasks.length ? current + 1 : -1;
  const tried = ran.includes(task.id) || solved.includes(task.id);

  return (
    <>
      <ApiWalkthrough lesson={lesson} send={box?.send ?? null} onStep={saveWalk} />
      <div className="sql-grid api-grid" id="tasks" tabIndex={-1}>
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
                  title={tried ? undefined : "Send the request once first"}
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
          {box && !box.live && <p className="api-live">Requests are answered inside this page, so they won&apos;t show in the Network tab. Reload the page to fix that.</p>}
          <p className="sql-status" role="status">
            {status(box, busy, checked, failed)}
          </p>
          <QueryEditor lang="http" value={draft} onChange={setDraft} onRun={() => void run()} />
          <div className="sql-runbar">
            <button type="button" className="btn primary" onClick={() => void run()} disabled={!box || busy}>
              <Icon name="play" />
              Send
            </button>
            <button type="button" className="btn ghost sm" onClick={() => setDraft(task.starter)} disabled={draft === task.starter}>
              <Icon name="replay" />
              Reset to the starter
            </button>
            <span className="hint">
              <kbd>Ctrl</kbd> + <kbd>Enter</kbd> sends
            </span>
          </div>
        </div>

        <div className="sql-check">
          <ApiFeedbackCard feedback={checked?.feedback ?? null} onNext={nextIndex >= 0 ? () => pick(nextIndex) : undefined} />
          <section className="sql-result api-result" aria-labelledby="result-title">
            <h3 id="result-title">Response</h3>
            {!checked ? (
              <p className="sql-more">The reply shows here after you send.</p>
            ) : !checked.exchanges.length ? (
              <p className="sql-more">Nothing was sent: the request doesn&apos;t read as HTTP.</p>
            ) : (
              <ExchangeList exchanges={checked.exchanges} part="response" />
            )}
          </section>
          <section className="sql-dataset api-ref-card" aria-labelledby="api-ref-title">
            <h3 id="api-ref-title">Shop API</h3>
            <ApiReference caption="Every request the shop answers" options={lesson.shop} />
          </section>
          <div className="nav-btns">
            {nextIndex >= 0 ? (
              <button type="button" className="btn primary" onClick={() => pick(nextIndex)}>
                Next task
                <Icon name="arrowRight" />
              </button>
            ) : (
              <Link className="btn primary" href={`/apis/${slug}/cheatsheet`}>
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
