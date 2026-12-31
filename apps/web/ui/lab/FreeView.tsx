"use client";

import Link from "next/link";
import { evaluate, PARTS, type LabResult } from "@tintelix/content/lab";
import type { LabDesign } from "@tintelix/schema";
import type { Store } from "@tintelix/store";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../Icon";
import { getStore } from "../store";
import { addPart, sameLayout } from "./design";
import { useDots } from "./dots";
import { clampTraffic, dropFreeStash, FREE_PARTS, FREE_START, FREE_TRAFFIC, loadFree, stashFree, writeFree, type FreeState } from "./free";
import { HowNumbers } from "./HowNumbers";
import { LabCanvas } from "./LabCanvas";
import { Palette } from "./Palette";
import { PartPanel } from "./PartPanel";
import { Results, summaryLine } from "./Results";
import { decodeShare, encodeShare } from "./share";
import { TrafficPanel } from "./TrafficPanel";
import { num } from "./wires";

/** Where the page reads a shared link from, and clears it: the address bar, or a stand-in in tests. */
export interface FreeLocation {
  hash: () => string;
  clear: () => void;
  /** The page's address without the `#…`. */
  base: () => string;
}

const browserLocation: FreeLocation = {
  hash: () => window.location.hash,
  clear: () => window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search),
  base: () => window.location.origin + window.location.pathname,
};

const START: FreeState = { design: FREE_START, traffic: FREE_TRAFFIC };
/** Traffic compared by value, whatever order the extras were switched on in. */
const sameTraffic = (a: FreeState, b: FreeState) => JSON.stringify(clampTraffic(a.traffic)) === JSON.stringify(clampTraffic(b.traffic));
/** The same design with every box in the same place, and the same traffic: a layout counts as part of a design. */
const sameState = (a: FreeState, b: FreeState) => sameLayout(a.design, b.design) && sameTraffic(a, b);

/** The design with every box at 0,0: the model ignores positions, so moving a box doesn't re-run it. */
const runKey = (d: LabDesign) => JSON.stringify({ parts: d.parts.map((p) => ({ ...p, x: 0, y: 0 })), links: d.links });

interface Props {
  store?: Store;
  reducedMotion?: boolean;
  location?: FreeLocation;
}

type Copy = "idle" | "copied" | "manual";

/** Only an address fragment that looks like a share code is one; others (the skip link's `#main`) are left alone. */
const SHARE_CODE = /^#?v\d+(~|%7E)/i;

/**
 * The canvas with its dots. The dots move every frame, so they live here: only the canvas redraws,
 * not the whole page.
 */
function LiveCanvas({ motion, result, ...canvas }: { motion: boolean; result: LabResult } & Omit<React.ComponentProps<typeof LabCanvas>, "dots">) {
  const dots = useDots(canvas.design, result, 0, motion && result.ok, Infinity);
  return (
    <>
      <LabCanvas {...canvas} dots={dots} />
      {motion && result.ok && <p className="lab-caption">Dots show where requests go; the numbers come from the model.</p>}
    </>
  );
}

/** Free build: every part, the learner's own traffic, numbers that change as they build, and share links. */
export function FreeView({ store: given, reducedMotion, location }: Props) {
  const store = given ?? getStore();
  const loc = location ?? browserLocation;
  const [state, setState] = useState<FreeState>(START);
  const [ready, setReady] = useState(false);
  const [kept, setKept] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [asking, setAsking] = useState<FreeState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copy, setCopy] = useState<Copy>("idle");
  const [announce, setAnnounce] = useState("");
  const [motion, setMotion] = useState(false);
  const edited = useRef(false);
  /** Nothing can be changed until the save has loaded, so a tap while the page starts can't overwrite it. */
  const loadedRef = useRef(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** A free save exists, or the learner has changed something here. */
  const hasOwn = useRef(false);
  const current = useRef(state);
  current.current = state;
  const root = useRef<HTMLElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const manualField = useRef<HTMLInputElement>(null);
  const focusNext = useRef<string | null>(null);

  useEffect(() => {
    setMotion(reducedMotion !== undefined ? !reducedMotion : !(typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches));
  }, [reducedMotion]);

  // Every change is saved at once, except a box being dragged: that's saved once, when it's let go.
  const pending = useRef<FreeState | null>(null);
  const inflight = useRef<FreeState | null>(null);
  const flush = useCallback(() => {
    const s = pending.current;
    pending.current = null;
    if (!s) return;
    inflight.current = s;
    void writeFree(store, s)
      // The store has the latest save: a copy kept as the page was left is no longer needed.
      .then(() => {
        if (!pending.current && inflight.current === s) dropFreeStash();
      })
      .catch(() => {})
      .finally(() => {
        if (inflight.current === s) inflight.current = null;
      });
  }, [store]);
  const persist = useCallback(
    (s: FreeState, dragging = false) => {
      pending.current = s;
      if (!dragging) flush();
    },
    [flush],
  );
  useEffect(() => {
    const leave = () => {
      const s = pending.current ?? inflight.current;
      if (s) stashFree(s);
      flush();
    };
    // Back from the back-forward cache, the page is alive again: its kept copy goes, unless a save is still on its way.
    const back = (e: Event) => {
      if ((e as PageTransitionEvent).persisted && !pending.current && !inflight.current) dropFreeStash();
    };
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", back);
    return () => {
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", back);
      flush();
    };
  }, [flush]);

  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  const replace = useCallback(
    (s: FreeState) => {
      hasOwn.current = true;
      setState(s);
      persist(s);
      setSelected(null);
      setProblem(null);
    },
    [persist],
  );

  /** A shared link in the address: open it, ask first, or say it can't be read; then take it off the address. */
  const openLink = useCallback(() => {
    const hash = loc.hash();
    if (!SHARE_CODE.test(hash)) return;
    loc.clear();
    const shared = decodeShare(hash);
    setAsking(null);
    if (!shared) {
      setNotice("This link's design couldn't be read, so here's your own.");
      return;
    }
    setNotice(null);
    if (!hasOwn.current || sameState(current.current, shared)) replace(shared);
    else setAsking(shared);
  }, [loc, replace]);

  useEffect(() => {
    let live = true;
    void Promise.all([store.available(), loadFree(store)]).then(([ok, saved]) => {
      if (!live) return;
      setKept(ok);
      if (saved) hasOwn.current = true;
      if (saved && !edited.current) {
        setState(saved);
        current.current = saved;
      }
      loadedRef.current = true;
      setReady(true);
      // Only now, with the learner's own design known, can a link be weighed against it.
      openLink();
    });
    return () => {
      live = false;
    };
  }, [store, openLink]);

  useEffect(() => {
    if (!ready) return;
    window.addEventListener("hashchange", openLink);
    return () => window.removeEventListener("hashchange", openLink);
  }, [ready, openLink]);

  useEffect(() => {
    if (asking) openButton.current?.focus();
  }, [asking]);

  const change = (next: FreeState, dragging = false) => {
    if (!loadedRef.current) return;
    edited.current = true;
    hasOwn.current = true;
    const gone = selected ? state.design.parts.find((p) => p.id === selected && !next.design.parts.some((q) => q.id === p.id)) : undefined;
    if (gone) {
      setSelected(null);
      focusNext.current = `.lab-palette button[aria-label="${PARTS[gone.kind].name}"]`;
    }
    const added = next.design.parts.find((p) => !state.design.parts.some((q) => q.id === p.id));
    if (added && added.kind !== "partner") focusNext.current = `.lab-inner[data-editable] .lab-box[data-part="${added.id}"]`;
    setState(next);
    persist(next, dragging);
    setProblem(null);
  };
  const update = (design: LabDesign, dragging = false) => {
    if (design !== state.design && loadedRef.current) change({ ...state, design }, dragging);
  };

  useEffect(() => {
    const sel = focusNext.current;
    if (!sel) return;
    focusNext.current = null;
    root.current?.querySelector<HTMLElement>(sel)?.focus();
  }, [state.design]);

  const key = runKey(state.design);
  const result = useMemo(() => evaluate(JSON.parse(key) as LabDesign, state.traffic), [key, state.traffic]);

  // One short line for screen readers once the changes settle; the full results aren't re-announced.
  useEffect(() => {
    const t = setTimeout(() => setAnnounce(summaryLine(result, state.traffic)), 500);
    return () => clearTimeout(t);
  }, [result, state.traffic]);

  /**
   * The link to the design as it is now; the hand-copy box follows later changes. Worked out only once
   * there's a page address (never while the page is prerendered).
   */
  const linkNow = () => `${loc.base()}#${encodeShare(state)}`;
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(linkNow());
      setCopy("copied");
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopy((c) => (c === "copied" ? "idle" : c)), 3000);
    } catch {
      setCopy("manual");
    }
  };
  // Select the hand-copy link once, when its box appears; selecting again would pull focus back to it.
  useEffect(() => {
    if (copy === "manual") manualField.current?.select();
  }, [copy]);

  /** After the question is answered, focus goes to the page's heading rather than being lost. */
  const answer = (open: boolean) => {
    if (open && asking) replace(asking);
    setAsking(null);
    heading.current?.focus();
  };

  const startOver = () => {
    if (!loadedRef.current) return;
    edited.current = true;
    replace(START);
    setConfirm(false);
  };

  const t = state.traffic;
  const part = state.design.parts.find((p) => p.id === selected);
  const atStart = sameLayout(state.design, START.design) && sameTraffic(state, START);

  return (
    <main ref={root} className={`page lab-page lab-free-page${ready ? " lab-ready" : ""}`}>
      <header className="page-head">
        <div className="crumb">
          <Link href="/lab">Design Lab</Link>
          <Icon name="arrowRight" />
        </div>
        <h1 ref={heading} tabIndex={-1}>
          Free build
        </h1>
        <p className="lead">Every part, your own traffic, and numbers that change as you build. Copy a link to share what you made.</p>
        {!kept && <p className="lab-note">Your design won&apos;t be kept in this browser.</p>}
        {/* Always in the page, so a notice is announced when it appears. */}
        <div className="lab-notices" role="status">
          {notice && <p className="lab-note">{notice}</p>}
        </div>
        {asking && (
          <div className="lab-ask" role="group" aria-label="Shared design" aria-describedby="lab-ask-text">
            <p id="lab-ask-text">Open the shared design? It replaces the one on your canvas.</p>
            <button ref={openButton} type="button" className="btn sm primary" aria-describedby="lab-ask-text" onClick={() => answer(true)}>
              Open it
            </button>
            <button type="button" className="btn sm ghost" aria-describedby="lab-ask-text" onClick={() => answer(false)}>
              Keep mine
            </button>
          </div>
        )}
      </header>

      <div className="lab-free-edit" inert={!ready}>
      <TrafficPanel state={state} onChange={(s) => change(s)} />

      <div className="lab-work">
        <Palette design={state.design} onAdd={(kind, at) => update(addPart(state.design, kind, at))} parts={FREE_PARTS} traffic={t} />
        <div className="lab-main">
          <LiveCanvas
            motion={motion}
            result={result}
            design={state.design}
            selected={selected}
            onSelect={setSelected}
            onChange={update}
            onDragEnd={flush}
            onProblem={setProblem}
            loads={result.ok ? result.parts : null}
            usersNote={`${num(t.reads + t.writes)} a second`}
            traffic={t}
            label="Your design"
          />
          {problem && <p className="lab-problem">{problem}</p>}
          <div className="lab-actions">
            <button type="button" className="btn primary" onClick={() => void copyLink()}>
              Copy link
            </button>
            {confirm ? (
              <span className="lab-confirm">
                Start over? Your design and traffic go back to the starting ones.
                <button type="button" className="btn sm" onClick={startOver}>
                  Start over
                </button>
                <button type="button" className="btn sm ghost" onClick={() => setConfirm(false)}>
                  Keep my design
                </button>
              </span>
            ) : (
              <button type="button" className="btn ghost" disabled={atStart} onClick={() => setConfirm(true)}>
                Start over
              </button>
            )}
            {/* Always in the page, empty until a copy, so "Link copied" is announced. */}
            <span className="lab-copied" role="status">
              {copy === "copied" ? "Link copied" : ""}
            </span>
          </div>
          {copy === "manual" && (
            <label className="lab-copy-manual">
              Copy this link
              <input readOnly value={linkNow()} ref={manualField} onFocus={(e) => e.currentTarget.select()} />
            </label>
          )}
          {part && (
            <PartPanel
              design={state.design}
              part={part}
              onChange={update}
              usersNote={t.writes ? `Your traffic: ${num(t.reads)} reads and ${num(t.writes)} writes a second.` : `Your traffic: ${num(t.reads)} reads a second.`}
              shards
              traffic={t}
              partner={!!t.partner}
              parts={FREE_PARTS}
            />
          )}
          <section className="lab-status-box lab-free-results" aria-label="Results">
            <Results traffic={t} design={state.design} result={result} />
          </section>
          <p className="sr-only" role="status" aria-live="polite">
            {announce}
          </p>
          <HowNumbers kinds={FREE_PARTS} traffic={t} />
        </div>
      </div>
      </div>
    </main>
  );
}

