"use client";

import Link from "next/link";
import { checkGoals, evaluate, PARTS, type LabResult } from "@tintelix/content/lab";
import type { LabChallenge, LabDesign, LabPartKind } from "@tintelix/schema";
import type { Store } from "@tintelix/store";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../Icon";
import { getStore } from "../store";
import { addPart, sameDesign } from "./design";
import { useDots } from "./dots";
import { LabCanvas } from "./LabCanvas";
import { Palette } from "./Palette";
import { PartPanel } from "./PartPanel";
import { Results } from "./Results";
import { loadSave, writeSave, type LabSave } from "./saved";
import { num } from "./wires";

interface Props {
  challenge: LabChallenge;
  /** The lessons the challenge uses, with their titles (the page looks them up). */
  lessons: { href: string; title: string }[];
  store?: Store;
  reducedMotion?: boolean;
}

const KINDS: LabPartKind[] = ["lb", "app", "cache", "db"];

/** One Design Lab challenge: the brief, the goals, the canvas, Run load, results and the pass. */
export function ChallengeView({ challenge, lessons, store: given, reducedMotion }: Props) {
  const store = given ?? getStore();
  const [save, setSave] = useState<LabSave>({ design: challenge.start, passed: false, touched: false });
  const [ready, setReady] = useState(false);
  const [kept, setKept] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<LabResult | null>(null);
  const [changed, setChanged] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [runId, setRunId] = useState(0);
  const edited = useRef(false);
  const root = useRef<HTMLElement>(null);
  /** What gets keyboard focus after the next change: a part just added, or the palette button of one just removed. */
  const focusNext = useRef<string | null>(null);
  const [motion, setMotion] = useState(false);

  useEffect(() => {
    setMotion(reducedMotion !== undefined ? !reducedMotion : !(typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches));
  }, [reducedMotion]);

  useEffect(() => {
    let live = true;
    void Promise.all([store.available(), loadSave(store, challenge)]).then(([ok, s]) => {
      if (!live) return;
      setKept(ok);
      if (!edited.current) setSave(s);
      else
        // Edits made while the save was loading win over its design, but never lose its pass.
        setSave((cur) => {
          const merged = { ...cur, passed: cur.passed || s.passed, touched: cur.touched || s.touched };
          void writeSave(store, challenge.id, merged).catch(() => {});
          return merged;
        });
      setReady(true);
    });
    return () => {
      live = false;
    };
  }, [store, challenge]);

  const persist = useCallback((s: LabSave) => void writeSave(store, challenge.id, s).catch(() => {}), [store, challenge.id]);

  const update = (design: LabDesign) => {
    if (design === save.design) return;
    edited.current = true;
    const next = { ...save, design, touched: true };
    setSave(next);
    persist(next);
    if (result) {
      setResult(null);
      setChanged(true);
    }
    setProblem(null);
    const gone = selected ? save.design.parts.find((p) => p.id === selected && !design.parts.some((q) => q.id === p.id)) : undefined;
    if (gone) {
      setSelected(null);
      focusNext.current = `.lab-palette button[aria-label="${PARTS[gone.kind].name}"]`;
    }
    const added = design.parts.find((p) => !save.design.parts.some((q) => q.id === p.id));
    if (added) focusNext.current = `.lab-inner[data-editable] .lab-box[data-part="${added.id}"]`;
  };

  useEffect(() => {
    const sel = focusNext.current;
    if (!sel) return;
    focusNext.current = null;
    root.current?.querySelector<HTMLElement>(sel)?.focus();
  }, [save.design]);

  const run = () => {
    const r = evaluate(save.design, challenge.traffic);
    const passed = save.passed || (r.ok && checkGoals(save.design, challenge.traffic, r, challenge.goals).every((g) => g.met));
    const next = { ...save, passed, touched: true };
    edited.current = true;
    setSave(next);
    persist(next);
    setResult(r);
    setChanged(false);
    setProblem(null);
    setRunId((n) => n + 1);
  };

  const startOver = () => {
    edited.current = true;
    const next = { design: challenge.start, passed: save.passed, touched: false };
    setSave(next);
    persist(next);
    setResult(null);
    setChanged(false);
    setConfirm(false);
    setSelected(null);
  };

  const t = challenge.traffic;
  const usersBox = `${num(t.reads + t.writes)} a second`;
  const usersPanel = `This challenge: ${num(t.reads)} reads and ${num(t.writes)} writes a second.`;
  const dots = useDots(save.design, result, runId, motion && !!result);
  const part = save.design.parts.find((p) => p.id === selected);
  const reference = useMemo(() => evaluate(challenge.reference, challenge.traffic), [challenge]);

  return (
    <main ref={root} className={`page lab-page${ready ? " lab-ready" : ""}`}>
      <header className="page-head">
        <div className="crumb">
          <Link href="/lab">Design Lab</Link>
          <Icon name="arrowRight" />
        </div>
        <h1>{challenge.title}</h1>
        {challenge.brief.map((p) => (
          <p key={p} className="lead">
            {p}
          </p>
        ))}
        <ul className="lab-goals" aria-label="Goals">
          <li>Serve every request ({num(t.reads + t.writes)} a second)</li>
          <li>p99 under {challenge.goals.p99Ms} ms</li>
          <li>At most {challenge.goals.machines} machines</li>
        </ul>
        {!kept && <p className="lab-note">Your design won&apos;t be kept in this browser.</p>}
      </header>

      <div className="lab-work">
        <Palette design={save.design} onAdd={(kind, at) => update(addPart(save.design, kind, at))} />
        <div className="lab-main">
          <LabCanvas
            design={save.design}
            selected={selected}
            onSelect={setSelected}
            onChange={update}
            onProblem={setProblem}
            loads={result?.ok ? result.parts : null}
            dots={dots}
            usersNote={usersBox}
            label="Your design"
          />
          {dots.length > 0 && <p className="lab-caption">Dots show where requests go; the numbers come from the model.</p>}
          {problem && <p className="lab-problem">{problem}</p>}
          <div className="lab-actions">
            <button type="button" className="btn primary" onClick={run}>
              Run load
            </button>
            {confirm ? (
              <span className="lab-confirm">
                Start over? Your design goes back to the starting one.
                <button type="button" className="btn sm" onClick={startOver}>
                  Start over
                </button>
                <button type="button" className="btn sm ghost" onClick={() => setConfirm(false)}>
                  Keep my design
                </button>
              </span>
            ) : (
              <button type="button" className="btn ghost" disabled={sameDesign(save.design, challenge.start)} onClick={() => setConfirm(true)}>
                Start over
              </button>
            )}
          </div>
          {part && <PartPanel design={save.design} part={part} onChange={update} usersNote={usersPanel} />}
          {/* Always in the page, empty until a run, so the first results are announced. */}
          <div role="status" className="lab-status">
            {result ? (
              <div className="lab-status-box">
                <Results challenge={challenge} design={save.design} result={result} />
              </div>
            ) : changed ? (
              <div className="lab-status-box">Changed since the last run</div>
            ) : null}
          </div>
          {save.passed && (
            <section className="lab-passed" aria-label="Passed ✓">
              <h2>Passed ✓</h2>
              <p>
                {reference.ok && reference.p99 !== null
                  ? `The lesson's design: ${reference.p99} ms p99 on ${reference.machines} machines, with ${PARTS[challenge.reference.parts.find((p) => p.id === reference.busiest.id)!.kind].plural} ${Math.round(reference.busiest.busy * 100)}% busy.`
                  : "The lesson's design:"}
              </p>
              <LabCanvas design={challenge.reference} loads={reference.ok ? reference.parts : null} readOnly usersNote={usersBox} label="The lesson's design" />
              <p className="lab-lessons">
                Lessons it uses:{" "}
                {lessons.map((l, i) => (
                  <span key={l.href}>
                    {i > 0 && " · "}
                    <a href={l.href}>{l.title}</a>
                  </span>
                ))}
              </p>
              <Link className="btn" href="/lab">
                Back to Design Lab
              </Link>
            </section>
          )}
          <details className="lab-how">
            <summary>How the numbers work</summary>
            <ul>
              {KINDS.map((k) => (
                <li key={k}>
                  {PARTS[k].name}: about {num(PARTS[k].capacity)} requests a second per machine, working on {PARTS[k].workers} at once, {PARTS[k].workMs} ms each on average. {PARTS[k].source}
                </li>
              ))}
            </ul>
            <p>
              Each machine is a queue with workers, as in the Queueing lesson: requests arrive at random, and the busier a machine is, the longer they wait. p99 is worked out by sending 20,000 requests through your design, each part&apos;s time drawn from its queue, and taking the
              time 99 in 100 finish within. The same design always gives the same number. It&apos;s time inside your servers: the trip over the internet isn&apos;t counted.
            </p>
          </details>
        </div>
      </div>
    </main>
  );
}
