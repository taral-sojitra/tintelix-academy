"use client";

import { useEffect, useRef, useState } from "react";
import type { Checked } from "@tintelix/sql";
import type { SqlClient } from "../sql/client";
import { Icon } from "../Icon";
import { changedNote } from "../sql/changedNote";
import { FeedbackCard } from "../sql/FeedbackCard";
import { Md } from "../sql/Md";
import { QueryEditor } from "../sql/QueryEditor";
import { ResultTable } from "../sql/ResultTable";
import { runStatus } from "../sql/status";
import type { TaskCardContent } from "./data";
import type { Engines } from "./engines";
import type { CardResult } from "./QuestionCard";

/** The status line when the database didn't come up; a run tries again. */
const NO_START = "The practice database couldn't start. Try again, and if it still won't, reload the page.";

/**
 * A SQL task to solve again, in its lesson's database: Run checks it the way the lesson does. Passing marks it right;
 * Show the solution puts the lesson's solution in and marks it wrong. Wrong runs and the hint don't count.
 */
export function SqlTaskCard({ content, engines, result, onResult }: { content: TaskCardContent; engines: Engines; result: CardResult | null; onResult: (correct: boolean, answer: string) => void }) {
  const { task } = content;
  // The client is taken when the card mounts, not while it renders: a session that stops its engines (StrictMode's
  // extra unmount, say) hands the remounted card a fresh one rather than the stopped one.
  const [client, setClient] = useState<SqlClient | null>(null);
  const [draft, setDraft] = useState(task.starter);
  const [booted, setBooted] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [hint, setHint] = useState(false);
  const marked = useRef(result !== null);
  marked.current = marked.current || result !== null;
  // A run can finish after the card is gone (the session ended mid-run): it never marks a card no one is looking at.
  const mounted = useRef(false);
  // A card is shown in place of the button that was pressed (Start review, Next), so it takes the focus.
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    mounted.current = true;
    root.current?.focus();
    return () => {
      mounted.current = false;
    };
  }, []);
  // The verdict takes the focus once, when the card is marked, so a screen reader reads it; typing after that stays put.
  const verdict = useRef<HTMLDivElement>(null);
  const isMarked = result !== null;
  useEffect(() => {
    if (isMarked) verdict.current?.focus();
  }, [isMarked]);

  useEffect(() => {
    let live = true;
    const c = engines.sql(content);
    setClient(c);
    void c.ready().then((ok) => live && setBooted(ok));
    return () => {
      live = false;
    };
  }, [engines, content]);

  const run = async () => {
    if (busy || !client) return;
    setBusy(true);
    const sql = draft;
    const got = await client.check(task, sql);
    if (!mounted.current) return;
    setChecked(got);
    setBusy(false);
    // A run that reached the database means it's up, whatever the start said.
    if (got.run.ok) setBooted(true);
    if (got.feedback.ok && !marked.current) {
      marked.current = true;
      onResult(true, sql);
    }
  };

  const giveUp = () => {
    setDraft(task.solution);
    if (marked.current) return;
    marked.current = true;
    onResult(false, task.solution);
  };

  const status = booted === false && !checked ? NO_START : runStatus(checked, busy, booted !== null);
  const ran = checked?.run.ok ? checked.run : null;

  return (
    <article ref={root} tabIndex={-1} className={`px-card px-task${result ? (result.correct ? " right" : " wrong") : ""}`} aria-label="Task card">
      <p className="eyebrow">
        Task · {content.title}
      </p>
      <div className="px-prompt">
        <Md text={task.prompt} />
      </div>
      <div className="tk-btns">
        <button type="button" className="btn sm" aria-expanded={hint} onClick={() => setHint((h) => !h)}>
          <Icon name="bulb" />
          Show hint
        </button>
        <button type="button" className="btn sm" onClick={giveUp} disabled={result !== null}>
          <Icon name="sheet" />
          Show the solution
        </button>
      </div>
      {hint && (
        <p className="tk-hint">
          <Md text={task.hint} />
        </p>
      )}
      <p className="sql-status" role="status">
        {status}
      </p>
      <QueryEditor value={draft} onChange={setDraft} onRun={() => void run()} />
      <div className="sql-runbar">
        <button type="button" className="btn primary" onClick={() => void run()} disabled={busy}>
          <Icon name="play" />
          Run
        </button>
        <span className="hint">
          <kbd>Ctrl</kbd> + <kbd>Enter</kbd> runs
        </span>
      </div>
      {checked && <FeedbackCard feedback={checked.feedback} />}
      {ran &&
        (ran.result.columns.length ? (
          <div className="px-task-result">
            <ResultTable
              columns={ran.result.columns}
              rows={ran.result.rows}
              ranks={checked!.feedback.ok || checked!.feedback.kind !== "order" ? undefined : checked!.feedback.shouldBe}
              caption="Your result"
              max={50}
            />
          </div>
        ) : (
          <p className="sql-more">{changedNote(ran.command, ran.rowCount)}</p>
        ))}
      {result && (
        <div className="px-verdict" tabIndex={-1} ref={verdict}>
          <p>
            <b>{result.correct ? "Solved." : "Not this time."}</b> {result.correct ? "It comes back in a few days." : "You looked at the solution, so it comes back tomorrow."}
          </p>
          <p className="eyebrow">The lesson's solution</p>
          <pre>
            <code>{task.solution}</code>
          </pre>
        </div>
      )}
    </article>
  );
}
