"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SqlLesson, SqlStep } from "@tintelix/schema";
import type { StepRun } from "@tintelix/sql";
import { Icon } from "../Icon";
import type { SqlClient } from "./client";
import { Md } from "./Md";
import { StepPanels, firstTab, type Panel } from "./StepPanels";
import { StepPredict } from "./StepPredict";
import { recordPrediction } from "../practice/record";
import { getStore } from "../store";

const TAGS: Record<SqlStep["tag"], string> = {
  concept: "Concept",
  query: "Query",
  predict: "Predict",
  "watch-out": "Watch out",
  "data-change": "Data change",
  pattern: "Pattern",
};

type Fetched = StepRun | { error: string };
const failed = (r: Fetched | undefined): r is { error: string } => !!r && "error" in r;

/** The step a ?step= link names, or null when there's no link or it names no step. */
function linkedStep(walk: SqlStep[]): number | null {
  const id = new URLSearchParams(window.location.search).get("step");
  const i = id === null ? -1 : walk.findIndex((s) => s.id === id);
  return i < 0 ? null : i;
}

/** Drops ?step= from the address once it has opened its step, so a reload starts at step 1 again. */
function dropStepLink() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("step")) return;
  url.searchParams.delete("step");
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
}

/**
 * A SQL lesson's guided walkthrough (LLD §13): steps with a tag, a query and three panels, before the tasks.
 * Each step is worked out by the worker from a clean shop; the next one is fetched while this one is read.
 */
export function Walkthrough({ lesson, client, onStep }: { lesson: SqlLesson; client: Pick<SqlClient, "step"> | null; onStep?: (index: number) => void }) {
  const walk = lesson.walk;
  const [at, setAt] = useState(0);
  const [opened, setOpened] = useState(false);
  const [runs, setRuns] = useState<Record<number, Fetched>>({});
  const [attempt, setAttempt] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [tabs, setTabs] = useState<Record<number, Panel>>({});
  const section = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const asked = useRef<{ client: unknown; steps: Set<number> }>({ client: null, steps: new Set() });
  const [reduced] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

  // The address is read after hydration, so the server's page and the first client render agree. Only a link
  // moves the step: when effects run twice (strict mode), the second run finds the link gone and leaves it be.
  useEffect(() => {
    const linked = linkedStep(walk);
    if (linked !== null) setAt(linked);
    dropStepLink();
    setOpened(true);
  }, [walk]);

  // Reports each step reached, so Practice can offer the questions on it.
  useEffect(() => {
    if (opened) onStep?.(at);
  }, [opened, at, onStep]);

  // Fetch this step and the next one, each once per client; a failed fetch can be tried again.
  useEffect(() => {
    if (!client || !opened) return;
    if (asked.current.client !== client) asked.current = { client, steps: new Set() };
    let live = true;
    for (const i of [at, at + 1]) {
      if (i >= walk.length || runs[i] || asked.current.steps.has(i)) continue;
      asked.current.steps.add(i);
      void client.step(walk, i).then((r) => {
        if (!live && asked.current.client !== client) return;
        if (failed(r)) asked.current.steps.delete(i);
        setRuns((prev) => ({ ...prev, [i]: r }));
      });
    }
    return () => {
      live = false;
    };
  }, [client, opened, at, attempt, walk, runs]);

  const go = useCallback((i: number) => setAt((now) => (i < 0 || i >= walk.length ? now : i)), [walk.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      // Only on the page itself or inside the walkthrough: never in the editor, the tasks or anywhere else.
      if (t && t !== document.body && !section.current?.contains(t)) return;
      go(e.key === "ArrowRight" ? at + 1 : at - 1);
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [at, go]);

  const step = walk[at]!;
  const fetched = runs[at];
  const view = step.app === null ? null : (step.app ?? lesson.app ?? null);
  const covered = !!step.predict && answers[step.id] === undefined;
  const lines = step.sql?.split("\n") ?? [];
  const last = walk.length - 1;
  return (
    <section className="walk" ref={section} aria-labelledby="walk-h">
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
        <h3 ref={heading} tabIndex={-1}>
          {step.title}
        </h3>
        <p className="walk-body">
          <Md text={step.body} />
        </p>
        {step.sql && (
          <pre className="walk-sql" aria-label="The step's query">
            <code>
              {lines.map((l, i) => (
                <span key={i} className={step.hl?.includes(i + 1) ? "hl" : undefined}>
                  {l}
                  {i < lines.length - 1 ? "\n" : ""}
                </span>
              ))}
            </code>
          </pre>
        )}
        {step.params && <p className="walk-params">Sent with {step.params.map((v, i) => `$${i + 1} = “${v}”`).join(", ")}</p>}
        {step.predict && <StepPredict key={step.id} predict={step.predict} chosen={answers[step.id]} onPick={(i) => {
              setAnswers((a) => ({ ...a, [step.id]: i }));
              void recordPrediction(getStore(), lesson.id, step.id, i, i === step.predict!.answer);
            }} />}
      </div>
      {failed(fetched) && (
        <div className="walk-error" role="alert">
          <p>{fetched.error}</p>
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              setRuns(({ [at]: _gone, ...rest }) => rest);
              setAttempt((n) => n + 1);
              // This button goes away with the error, so focus moves to the step rather than to nowhere.
              heading.current?.focus();
            }}
          >
            <Icon name="replay" />
            Try again
          </button>
        </div>
      )}
      <StepPanels
        step={step}
        view={view}
        run={failed(fetched) ? undefined : fetched}
        waiting={client ? "Working out this step…" : "Starting Postgres in your browser…"}
        covered={covered}
        tab={tabs[at] ?? firstTab(step)}
        onTab={(p) => setTabs((t) => ({ ...t, [at]: p }))}
        reduced={reduced}
        numberOf={(id) => walk.findIndex((x) => x.id === id) + 1}
      />
      {step.callouts && step.callouts.length > 0 && (
        <ol className="walk-callouts" aria-label="Notes on this step">
          {step.callouts.map((c, i) => (
            <li key={i}>
              <span className="pin">{i + 1}</span>
              <Md text={c.text} />
            </li>
          ))}
        </ol>
      )}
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
        {/* One button for every step, so keyboard focus stays put when it reaches the last one. */}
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
