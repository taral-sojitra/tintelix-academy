"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { appRows, builtByBrowser, runApiStep, type ApiStepRun, type Send } from "@tintelix/api";
import type { ApiLesson, ApiStep, AppView } from "@tintelix/schema";
import { Icon } from "../Icon";
import { AppScreen } from "../sql/AppScreen";
import { Md } from "../sql/Md";
import { StepPredict } from "../sql/StepPredict";
import { ApiReference } from "./ApiReference";
import { ExchangeList, Reply } from "./ExchangeView";
import { recordPrediction } from "../practice/record";
import { getStore } from "../store";
import { inScrollRegion } from "../keys";

const TAGS: Record<ApiStep["tag"], string> = { concept: "Concept", request: "Request", predict: "Predict", "watch-out": "Watch out", pattern: "Pattern" };

export type ApiPanel = "api" | "request" | "response" | "app";
const NAMES: Record<ApiPanel, string> = { api: "Shop API", request: "Request", response: "Response", app: "App" };

type Fetched = ApiStepRun | { kind: "error"; message: string };

/** The panels a step has: the endpoint list for a concept, else Request and Response, and App when it has a view. */
export const apiPanelsFor = (step: ApiStep, view: AppView | null): ApiPanel[] =>
  step.recorded ? ["request", "response"] : !step.request ? ["api"] : view ? ["request", "response", "app"] : ["request", "response"];
/** The tab a phone opens a step on: the reply, for a step that sends one. */
export const firstApiTab = (step: ApiStep): ApiPanel => (step.request || step.recorded ? "response" : "api");

function linkedStep(walk: ApiStep[]): number | null {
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
 * An API lesson's guided walkthrough: each step sends its request to a fresh shop and shows the request as it went,
 * the reply and the page an app builds from it (the APIs design, "Walkthrough"). The next step is sent while this one is read.
 */
export function ApiWalkthrough({ lesson, send, onStep }: { lesson: ApiLesson; send: Send | null; onStep?: (index: number) => void }) {
  const walk = lesson.walk;
  const [at, setAt] = useState(0);
  const [opened, setOpened] = useState(false);
  const [runs, setRuns] = useState<Record<number, Fetched>>({});
  const [attempt, setAttempt] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [tabs, setTabs] = useState<Record<number, ApiPanel>>({});
  const [host, setHost] = useState("");
  const section = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const asked = useRef<{ send: unknown; steps: Set<number> }>({ send: null, steps: new Set() });

  // Read after hydration, so the server's page and the first client render agree.
  useEffect(() => {
    const linked = linkedStep(walk);
    if (linked !== null) setAt(linked);
    dropStepLink();
    setHost(window.location.host);
    setOpened(true);
  }, [walk]);

  // Reports each step reached, so Practice can offer the questions on it.
  useEffect(() => {
    if (opened) onStep?.(at);
  }, [opened, at, onStep]);

  useEffect(() => {
    if (!send || !opened) return;
    if (asked.current.send !== send) asked.current = { send, steps: new Set() };
    for (const i of [at, at + 1]) {
      if (i >= walk.length || runs[i] || asked.current.steps.has(i)) continue;
      asked.current.steps.add(i);
      void runApiStep(walk[i]!, send, lesson.shop)
        .catch((): Fetched => ({ kind: "error", message: "The practice API didn't answer." }))
        .then((r) => {
          if (r.kind === "error") asked.current.steps.delete(i);
          setRuns((prev) => ({ ...prev, [i]: r }));
        });
    }
  }, [send, opened, at, attempt, walk, runs, lesson.shop]);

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
  const run = runs[at];
  const view = step.app === null ? null : (step.app ?? lesson.app ?? null);
  const covered = !!step.predict && answers[step.id] === undefined;
  const shown = step.request ?? step.recorded?.request;
  const lines = shown?.split("\n") ?? [];
  const last = walk.length - 1;
  const panels = apiPanelsFor(step, view);
  const wanted = tabs[at] ?? firstApiTab(step);
  const current = panels.includes(wanted) ? wanted : panels[0]!;
  const cover = <p className="walk-cover">Answer the question above to see the reply.</p>;
  const waiting = <p className="walk-wait">{send ? "Sending the request…" : "Starting the practice API…"}</p>;
  const exchanges = run?.kind === "sent" ? run.exchanges : null;
  const reply = exchanges?.at(-1)?.response;

  const body: Record<ApiPanel, React.ReactNode> = {
    api: <ApiReference options={lesson.shop} />,
    request:
      run?.kind === "recorded" ? (
        <>
          <pre className="api-msg">
            <code>{run.request}</code>
          </pre>
          <p className="api-note">Recorded: {step.recorded?.note ?? "the sandbox can't make this exchange, so this one was saved."}</p>
        </>
      ) : run?.kind === "parse" ? (
        <>
          <pre className="api-msg">
            <code>{step.request}</code>
          </pre>
          <p className="walk-wait">This request wasn&apos;t sent: it doesn&apos;t read as HTTP.</p>
        </>
      ) : exchanges ? (
        <>
          <ExchangeList exchanges={exchanges} part="request" host={host} />
          {!exchanges.some((x) => builtByBrowser(x.request)) && <p className="api-note">What your browser sent. Open your browser&apos;s Network tab to see it there too.</p>}
        </>
      ) : (
        waiting
      ),
    response: covered ? cover : run?.kind === "recorded" ? <Reply response={run.response} /> : run?.kind === "parse" ? <p className="walk-fail">{`Line ${run.line}: ${run.message}`}</p> : exchanges ? <ExchangeList exchanges={exchanges} part="response" /> : waiting,
    app: covered ? (
      cover
    ) : reply && view && reply.status < 300 && appRows(reply.body) ? (
      <AppScreen view={view} result={appRows(reply.body)!} />
    ) : (
      <p className="walk-wait">{reply || run?.kind === "parse" ? "The request failed, so the page has nothing to show." : "The page shows here."}</p>
    ),
  };

  const onTabKey = (e: React.KeyboardEvent, p: ApiPanel) => {
    const i = panels.indexOf(p);
    const to = e.key === "ArrowRight" ? panels[(i + 1) % panels.length] : e.key === "ArrowLeft" ? panels[(i - 1 + panels.length) % panels.length] : e.key === "Home" ? panels[0] : e.key === "End" ? panels.at(-1) : undefined;
    if (!to) return;
    e.preventDefault();
    e.stopPropagation();
    setTabs((t) => ({ ...t, [at]: to }));
    document.getElementById(`api-tab-${to}`)?.focus();
  };

  return (
    <section className="walk api-walk" ref={section} aria-labelledby="walk-h">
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
        {shown && (
          <pre className="walk-sql walk-req" aria-label="The step's request">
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
        {step.predict && <StepPredict key={step.id} predict={step.predict} chosen={answers[step.id]} onPick={(i) => {
              setAnswers((a) => ({ ...a, [step.id]: i }));
              void recordPrediction(getStore(), lesson.id, step.id, i, i === step.predict!.answer);
            }} />}
      </div>
      {run?.kind === "error" && (
        <div className="walk-error" role="alert">
          <p>{run.message}</p>
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              setRuns(({ [at]: _gone, ...rest }) => rest);
              setAttempt((n) => n + 1);
              heading.current?.focus();
            }}
          >
            <Icon name="replay" />
            Try again
          </button>
        </div>
      )}
      <div className="walk-panels" data-count={panels.length}>
        <div className="walk-tabs" role="tablist" aria-label="Panels">
          {panels.map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              id={`api-tab-${p}`}
              aria-selected={p === current}
              aria-controls={`api-panel-${p}`}
              tabIndex={p === current ? 0 : -1}
              onClick={() => setTabs((t) => ({ ...t, [at]: p }))}
              onKeyDown={(e) => onTabKey(e, p)}
            >
              {NAMES[p]}
            </button>
          ))}
        </div>
        {panels.map((p) => (
          <section key={p} id={`api-panel-${p}`} data-panel={p} className={`walk-panel${p === current ? " on" : ""}`} aria-labelledby={`api-h-${p}`}>
            <h4 id={`api-h-${p}`}>{NAMES[p]}</h4>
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
