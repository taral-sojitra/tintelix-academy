"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createShell, runShellStep, treeView, type ShellStepRun } from "@tintelix/shell";
import type { ShellLesson, ShellStep } from "@tintelix/schema";
import { Icon } from "../Icon";
import { Md } from "../sql/Md";
import { StepPredict } from "../sql/StepPredict";
import { Breakdown } from "./Breakdown";
import { FileView } from "./FileView";
import { Transcript } from "./Terminal";
import { recordPrediction } from "../practice/record";
import { inScrollRegion } from "../keys";
import { getStore } from "../store";

const TAGS: Record<ShellStep["tag"], string> = { concept: "Concept", command: "Command", predict: "Predict", "watch-out": "Watch out", pattern: "Pattern" };

export type ShellPanel = "terminal" | "files" | "breakdown";
const NAMES: Record<ShellPanel, string> = { terminal: "Terminal", files: "Files", breakdown: "Breakdown" };

/** A concept step shows the file view alone; every other step shows what ran, the files after it, and its parts. */
export const shellPanelsFor = (step: ShellStep): ShellPanel[] => (step.commands ? ["terminal", "files", "breakdown"] : ["files"]);

function linkedStep(walk: ShellStep[]): number | null {
  const id = new URLSearchParams(window.location.search).get("step");
  const i = id === null ? -1 : walk.findIndex((s) => s.id === id);
  return i < 0 ? null : i;
}

function dropStepLink() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("step")) return;
  url.searchParams.delete("step");
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
}

/**
 * A Linux lesson's guided walkthrough: each step runs its command lines on a fresh machine and shows the terminal, the
 * files as they end up and the last command's parts (the Linux design, "Walkthrough"). Everything runs in the page.
 */
export function ShellWalkthrough({ lesson, onStep }: { lesson: ShellLesson; onStep?: (index: number) => void }) {
  const walk = lesson.walk;
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [tabs, setTabs] = useState<Record<number, ShellPanel>>({});
  const section = useRef<HTMLElement>(null);
  const runs = useRef<Map<number, ShellStepRun>>(new Map());

  useEffect(() => {
    const linked = linkedStep(walk);
    if (linked !== null) setAt(linked);
    dropStepLink();
  }, [walk]);

  // Reports each step reached, so Practice can offer the questions on it.
  useEffect(() => {
    onStep?.(at);
  }, [at, onStep]);

  const go = useCallback((i: number) => setAt((now) => (i < 0 || i >= walk.length ? now : i)), [walk.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (t && t !== document.body && !section.current?.contains(t)) return;
      if (inScrollRegion(t)) return;
      go(e.key === "ArrowRight" ? at + 1 : at - 1);
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [at, go]);

  const step = walk[at]!;
  const run = useMemo(() => {
    if (!runs.current.has(at)) runs.current.set(at, runShellStep(step, lesson.start));
    return runs.current.get(at)!;
  }, [at, step, lesson.start]);
  const rows = useMemo(() => (run.kind === "ran" ? treeView(run.shell, run.changes) : treeView(createShell(lesson.start ?? {}))), [run, lesson.start]);

  const covered = !!step.predict && answers[step.id] === undefined;
  const lines = step.commands?.split("\n") ?? [];
  const last = walk.length - 1;
  const panels = shellPanelsFor(step);
  const wanted = tabs[at] ?? panels[0]!;
  const current = panels.includes(wanted) ? wanted : panels[0]!;
  const cover = <p className="walk-cover">Answer the question above to see what happens.</p>;

  const body: Record<ShellPanel, React.ReactNode> = {
    terminal: covered ? cover : run.kind === "ran" ? <div className="term term-ro"><Transcript entries={run.results} snapshots /></div> : null,
    files: covered ? cover : <FileView rows={rows} />,
    breakdown: run.kind === "ran" ? <Breakdown parts={run.parts} /> : null,
  };

  const onTabKey = (e: React.KeyboardEvent, p: ShellPanel) => {
    const i = panels.indexOf(p);
    const to = e.key === "ArrowRight" ? panels[(i + 1) % panels.length] : e.key === "ArrowLeft" ? panels[(i - 1 + panels.length) % panels.length] : e.key === "Home" ? panels[0] : e.key === "End" ? panels.at(-1) : undefined;
    if (!to) return;
    e.preventDefault();
    e.stopPropagation();
    setTabs((t) => ({ ...t, [at]: to }));
    document.getElementById(`sh-tab-${to}`)?.focus();
  };

  return (
    <section className="walk shell-walk" ref={section} aria-labelledby="walk-h">
      <div className="walk-head">
        <h2 id="walk-h" className="eyebrow">
          Walkthrough
        </h2>
        <a className="walk-skip" href="#tasks">
          Skip to tasks
        </a>
      </div>
      <p className="sr-only" aria-live="polite">
        Step {at + 1} of {walk.length}: {step.title}
      </p>
      <div className="walk-step">
        <div className="walk-top">
          <p className="walk-count">
            Step {at + 1} of {walk.length}
          </p>
          <span className={`walk-tag t-${step.tag}`}>{TAGS[step.tag]}</span>
        </div>
        <h3 tabIndex={-1}>{step.title}</h3>
        <p className="walk-body">
          <Md text={step.body} />
        </p>
        {step.commands && (
          <pre className="walk-sql walk-cmd" aria-label="The step's commands">
            <code>
              {lines.map((l, i) => (
                <span key={i} className={step.hl?.includes(i + 1) ? "hl" : undefined}>
                  {`$ ${l}`}
                  {i < lines.length - 1 ? "\n" : ""}
                </span>
              ))}
            </code>
          </pre>
        )}
        {step.predict && <StepPredict key={step.id} predict={step.predict} chosen={answers[step.id]} onPick={(i) => {
              setAnswers((a) => ({ ...a, [step.id]: i }));
              void recordPrediction(getStore(), lesson.id, step.id, i, i === step.predict!.answer);
            }} />}
      </div>
      <div className="walk-panels" data-count={panels.length}>
        <div className="walk-tabs" role="tablist" aria-label="Panels">
          {panels.map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              id={`sh-tab-${p}`}
              aria-selected={p === current}
              aria-controls={`sh-panel-${p}`}
              tabIndex={p === current ? 0 : -1}
              onClick={() => setTabs((t) => ({ ...t, [at]: p }))}
              onKeyDown={(e) => onTabKey(e, p)}
            >
              {NAMES[p]}
            </button>
          ))}
        </div>
        {panels.map((p) => (
          <section key={p} id={`sh-panel-${p}`} data-panel={p} className={`walk-panel${p === current ? " on" : ""}`} aria-labelledby={`sh-h-${p}`} tabIndex={0}>
            <h4 id={`sh-h-${p}`}>{NAMES[p]}</h4>
            {body[p]}
          </section>
        ))}
      </div>
      <details className="walk-describe">
        <summary>Describe this step</summary>
        <p>{step.summary}</p>
      </details>
      <nav className="walk-nav" aria-label="Walkthrough steps">
        <button type="button" className="btn" onClick={() => go(at - 1)} aria-disabled={at === 0 || undefined}>
          <Icon name="arrowLeft" />
          Back
        </button>
        <ol className="walk-dots">
          {walk.map((s, i) => (
            <li key={s.id}>
              <button type="button" className={i === at ? "on" : i < at ? "past" : ""} aria-current={i === at ? "step" : undefined} aria-label={`Step ${i + 1}: ${s.title}`} onClick={() => go(i)} />
            </li>
          ))}
        </ol>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            if (at < last) return go(at + 1);
            const tasks = document.getElementById("tasks");
            tasks?.scrollIntoView?.({ block: "start" });
            tasks?.focus();
          }}
        >
          {at < last ? "Next" : "Go to the tasks"}
          <Icon name="arrowRight" />
        </button>
      </nav>
    </section>
  );
}
