"use client";

import Link from "next/link";
import { checkGoals, evaluate, offeredParts, PARTS, type GoalCheck, type LabResult } from "@tintelix/content/lab";
import type { LabChallenge, LabDesign } from "@tintelix/schema";
import type { Store } from "@tintelix/store";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../Icon";
import { getStore } from "../store";
import { addPart, sameLayout } from "./design";
import { useDots } from "./dots";
import { LabCanvas } from "./LabCanvas";
import { Palette } from "./Palette";
import { PartPanel } from "./PartPanel";
import { HowNumbers } from "./HowNumbers";
import { Results } from "./Results";
import { dropStash, loadSave, stashSave, writeSave, type LabSave } from "./saved";
import { encodeShare } from "./share";
import { num } from "./wires";

interface Props {
  challenge: LabChallenge;
  /** The lessons the challenge uses, with their titles (the page looks them up). */
  lessons: { href: string; title: string }[];
  store?: Store;
  reducedMotion?: boolean;
}

/** What the busiest part of the lesson's design is called: "app servers", or a database's "read replicas" or "primaries". */
function busiestName(design: LabDesign, busiest: { id: string; which?: "primary" | "replicas" }): string {
  if (busiest.which) return busiest.which === "replicas" ? "read replicas" : "database primaries";
  return PARTS[design.parts.find((p) => p.id === busiest.id)!.kind].plural;
}

/** One Design Lab challenge: the brief, the goals, the canvas, Run load, results and the pass. */
export function ChallengeView({ challenge, lessons, store: given, reducedMotion }: Props) {
  const store = given ?? getStore();
  const [save, setSave] = useState<LabSave>({ design: challenge.start, passed: false, touched: false });
  const [ready, setReady] = useState(false);
  const [kept, setKept] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<LabResult | null>(null);
  /** The goals the last run met, worked out once per run (one machine down re-runs the model). */
  const [checks, setChecks] = useState<GoalCheck[]>([]);
  const [changed, setChanged] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [runId, setRunId] = useState(0);
  /** Nothing can be changed until the save has loaded, so a tap while the page starts can't overwrite it. */
  const loadedRef = useRef(false);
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
      setSave(s);
      loadedRef.current = true;
      setReady(true);
    });
    return () => {
      live = false;
    };
  }, [store, challenge]);

  // Every change is saved at once, except the moves of a box being dragged: that's saved once, when it's let go
  // (or when the page is left mid-drag).
  const pending = useRef<LabSave | null>(null);
  /** The save being written, until the store says it's done. */
  const inflight = useRef<LabSave | null>(null);
  const flush = useCallback(() => {
    const s = pending.current;
    pending.current = null;
    if (!s) return;
    inflight.current = s;
    void writeSave(store, challenge.id, s)
      // The store has the latest save: a copy kept as the page was left is no longer needed.
      .then(() => {
        if (!pending.current && inflight.current === s) dropStash(challenge.id);
      })
      .catch(() => {})
      .finally(() => {
        if (inflight.current === s) inflight.current = null;
      });
  }, [store, challenge.id]);
  const persist = useCallback(
    (s: LabSave, dragging = false) => {
      pending.current = s;
      if (!dragging) flush();
    },
    [flush],
  );
  useEffect(() => {
    // Leaving the page: a store write may not finish before the page is thrown away, so keep a copy too.
    const leave = () => {
      const s = pending.current ?? inflight.current;
      if (s) stashSave(challenge.id, s);
      flush();
    };
    // Back from the back-forward cache, the page is alive again: its kept copy goes, unless a save is still on its way.
    const back = (e: Event) => {
      if ((e as PageTransitionEvent).persisted && !pending.current && !inflight.current) dropStash(challenge.id);
    };
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", back);
    return () => {
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", back);
      flush();
    };
  }, [flush, challenge.id]);

  const update = (design: LabDesign, dragging = false) => {
    if (design === save.design || !loadedRef.current) return;
    const next = { ...save, design, touched: true };
    setSave(next);
    persist(next, dragging);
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
    if (!loadedRef.current) return;
    const r = evaluate(save.design, challenge.traffic);
    const met = checkGoals(save.design, challenge.traffic, r, challenge.goals);
    const passed = save.passed || (r.ok && met.every((g) => g.met));
    const next = { ...save, passed, touched: true };
    setSave(next);
    persist(next);
    setResult(r);
    setChecks(met);
    setChanged(false);
    setProblem(null);
    setRunId((n) => n + 1);
  };

  const startOver = () => {
    const next = { design: challenge.start, passed: save.passed, touched: false };
    setSave(next);
    persist(next);
    setResult(null);
    setChanged(false);
    setConfirm(false);
    setSelected(null);
    setProblem(null);
  };

  const t = challenge.traffic;
  const usersBox = `${num(t.reads + t.writes)} a second`;
  const usersPanel = t.writes ? `This challenge: ${num(t.reads)} reads and ${num(t.writes)} writes a second.` : `This challenge: ${num(t.reads)} reads a second.`;
  const dots = useDots(save.design, result, runId, motion && !!result);
  const part = save.design.parts.find((p) => p.id === selected);
  const reference = useMemo(() => evaluate(challenge.reference, challenge.traffic), [challenge]);
  const kinds = offeredParts(challenge);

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
          <li>
            {t.flood ? "Serve every normal request" : t.partner ? "Answer every request" : "Serve every request"} ({num(t.reads + t.writes)} a second)
          </li>
          <li>p99 under {challenge.goals.p99Ms} ms</li>
          {t.job && (
            <li>
              Send every {t.job.noun} ({num(t.writes)} a second)
            </li>
          )}
          {challenge.goals.oneDown && <li>Works with any one machine down</li>}
          {challenge.goals.freshReads && <li>Every read is fresh</li>}
          <li>At most {challenge.goals.machines} machines</li>
        </ul>
        {!kept && <p className="lab-note">Your design won&apos;t be kept in this browser.</p>}
      </header>

      <div className="lab-work" inert={!ready}>
        <Palette design={save.design} onAdd={(kind, at) => update(addPart(save.design, kind, at))} parts={kinds} traffic={t} />
        <div className="lab-main">
          <LabCanvas
            design={save.design}
            selected={selected}
            onSelect={setSelected}
            onChange={update}
            onDragEnd={flush}
            onProblem={setProblem}
            loads={result?.ok ? result.parts : null}
            dots={dots}
            usersNote={usersBox}
            traffic={t}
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
              <button type="button" className="btn ghost" disabled={sameLayout(save.design, challenge.start)} onClick={() => setConfirm(true)}>
                Start over
              </button>
            )}
          </div>
          {part && <PartPanel design={save.design} part={part} onChange={update} usersNote={usersPanel} shards={challenge.shards === true} traffic={t} partner={!!t.partner} parts={kinds} />}
          {/* Always in the page, empty until a run, so the first results are announced. */}
          <div role="status" className="lab-status">
            {result ? (
              <div className="lab-status-box">
                <Results traffic={t} design={save.design} result={result} checks={checks} />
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
                  ? `The lesson's design: ${reference.p99} ms p99 on ${reference.machines} machines, with ${busiestName(challenge.reference, reference.busiest)} ${Math.round(reference.busiest.busy * 100)}% busy.`
                  : "The lesson's design:"}
              </p>
              <LabCanvas design={challenge.reference} loads={reference.ok ? reference.parts : null} readOnly usersNote={usersBox} traffic={t} label="The lesson's design" />
              <p className="lab-lessons">
                Lessons it uses:{" "}
                {lessons.map((l, i) => (
                  <span key={l.href}>
                    {i > 0 && " · "}
                    <a href={l.href}>{l.title}</a>
                  </span>
                ))}
              </p>
              <p className="lab-passed-actions">
                {/* A full page load, so free build reads the design from the address. */}
                <a className="btn" href={`/lab/build#${encodeShare({ design: save.design, traffic: t })}`}>
                  Try it in free build
                </a>
                <Link className="btn ghost" href="/lab">
                  Back to Design Lab
                </Link>
              </p>
            </section>
          )}
          <HowNumbers kinds={kinds} traffic={t} goals={challenge.goals} />
        </div>
      </div>
    </main>
  );
}
