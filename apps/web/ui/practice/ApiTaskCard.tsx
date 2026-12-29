"use client";

import { useRef, useState } from "react";
import { checkApiTask, direct, type ApiChecked } from "@tintelix/api";
import { Icon } from "../Icon";
import { ApiFeedbackCard } from "../api/ApiFeedbackCard";
import { ApiReference } from "../api/ApiReference";
import { ExchangeList } from "../api/ExchangeView";
import { Md } from "../sql/Md";
import { QueryEditor } from "../sql/QueryEditor";
import type { ApiTaskContent } from "./data";
import type { CardResult } from "./QuestionCard";
import { TaskHelp, TaskVerdict, useTaskCardFocus } from "./TaskParts";

/**
 * The check an API task card runs: the lesson's own checker and shop options, answered in the page. The lesson page
 * sends through a service worker only so requests show in the Network tab; its tests check every solution this way.
 */
export const checkCard = (content: ApiTaskContent, input: string): Promise<ApiChecked> => checkApiTask(content.task, input, direct, content.shop);

function status(busy: boolean, checked: ApiChecked | null, failed: boolean): string {
  if (busy) return "Sending…";
  if (failed) return "Something went wrong checking that request. Try again.";
  if (!checked) return "Ready to send.";
  return checked.feedback.ok ? "The reply matches: task solved." : checked.exchanges.length ? "Sent. The reply isn't the one the task wants yet." : "Nothing was sent.";
}

/**
 * An API task to solve again: Send checks it against a fresh shop, the way its lesson does. Passing marks it right;
 * Show the solution (after asking) puts the lesson's solution in and marks it wrong. Wrong sends and the hint don't count.
 */
export function ApiTaskCard({ content, result, onResult }: { content: ApiTaskContent; result: CardResult | null; onResult: (correct: boolean, answer: string) => void }) {
  const { task } = content;
  const [draft, setDraft] = useState(task.starter);
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<ApiChecked | null>(null);
  const [failed, setFailed] = useState(false);
  const marked = useRef(result !== null);
  marked.current = marked.current || result !== null;
  const { root, verdict, mounted } = useTaskCardFocus(result);

  const send = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const input = draft;
    try {
      const got = await checkCard(content, input);
      if (!mounted.current) return;
      setChecked(got);
      if (got.feedback.ok && !marked.current) {
        marked.current = true;
        onResult(true, input);
      }
    } catch {
      if (mounted.current) setFailed(true);
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const giveUp = () => {
    setDraft(task.solution);
    if (marked.current) return;
    marked.current = true;
    onResult(false, task.solution);
  };

  return (
    <article ref={root} tabIndex={-1} className={`px-card px-task${result ? (result.correct ? " right" : " wrong") : ""}`} aria-label="Task card">
      <p className="eyebrow">Task · {content.title}</p>
      <div className="px-prompt">
        <Md text={task.prompt} />
      </div>
      <TaskHelp hint={task.hint} marked={result !== null} onGiveUp={giveUp} />
      <details className="px-shop">
        <summary>Shop API</summary>
        <ApiReference caption="Every request the shop answers" options={content.shop} />
      </details>
      <p className="sql-status" role="status">
        {status(busy, checked, failed)}
      </p>
      <QueryEditor lang="http" value={draft} onChange={setDraft} onRun={() => void send()} />
      <div className="sql-runbar">
        <button type="button" className="btn primary" onClick={() => void send()} disabled={busy}>
          <Icon name="play" />
          Send
        </button>
        <span className="hint">
          <kbd>Ctrl</kbd> + <kbd>Enter</kbd> sends
        </span>
      </div>
      {checked && <ApiFeedbackCard feedback={checked.feedback} />}
      {checked && (
        <section className="px-task-reply api-result" aria-label="Response">
          {checked.exchanges.length ? <ExchangeList exchanges={checked.exchanges} part="response" /> : <p className="sql-more">Nothing was sent: the request doesn&apos;t read as HTTP.</p>}
        </section>
      )}
      {result && <TaskVerdict result={result} solution={task.solution} verdict={verdict} />}
    </article>
  );
}
