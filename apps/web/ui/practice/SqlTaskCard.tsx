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
import type { SqlTaskContent } from "./data";
import type { Engines } from "./engines";
import type { CardResult } from "./QuestionCard";
import { TaskHelp, TaskVerdict, useTaskCardFocus } from "./TaskParts";

/** The status line when the database didn't come up; a run tries again. */
const NO_START = "The practice database couldn't start. Try again, and if it still won't, reload the page.";

/**
 * A SQL task to solve again, in its lesson's database: Run checks it the way the lesson does. Passing marks it right;
 * Show the solution puts the lesson's solution in and marks it wrong. Wrong runs and the hint don't count.
 */
export function SqlTaskCard({ content, engines, result, onResult }: { content: SqlTaskContent; engines: Engines; result: CardResult | null; onResult: (correct: boolean, answer: string) => void }) {
  const { task } = content;
  // The client is taken when the card mounts, not while it renders: a session that stops its engines (StrictMode's
  // extra unmount, say) hands the remounted card a fresh one rather than the stopped one.
  const [client, setClient] = useState<SqlClient | null>(null);
  const [draft, setDraft] = useState(task.starter);
  const [booted, setBooted] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<Checked | null>(null);
  const marked = useRef(result !== null);
  marked.current = marked.current || result !== null;
  const { root, verdict, mounted } = useTaskCardFocus(result);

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

  // While a run waits on Postgres starting, say it will run once it's up; a run after a failed start is just running.
  const status = busy ? (booted === null ? runStatus(null, true, false, true) : "Running…") : booted === false && !checked ? NO_START : runStatus(checked, false, booted !== null);
  const ran = checked?.run.ok ? checked.run : null;

  return (
    <article ref={root} tabIndex={-1} className={`px-card px-task${result ? (result.correct ? " right" : " wrong") : ""}`} aria-label="Task card">
      <p className="eyebrow">
        Task · {content.title}
      </p>
      <div className="px-prompt">
        <Md text={task.prompt} />
      </div>
      <TaskHelp hint={task.hint} marked={result !== null} onGiveUp={giveUp} />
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
      {result && <TaskVerdict result={result} solution={task.solution} verdict={verdict} />}
    </article>
  );
}
