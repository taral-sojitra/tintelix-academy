"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "../Icon";
import { Md } from "../sql/Md";
import type { CardResult } from "./QuestionCard";

/**
 * A task card's focus: the card takes it when it appears (in place of the Start review or Next button that was
 * pressed), and its verdict once, when the card is marked, so a screen reader reads it. `mounted` says whether the
 * card is still on screen, so a run that finishes after it's gone marks nothing.
 */
export function useTaskCardFocus(result: CardResult | null) {
  const root = useRef<HTMLElement>(null);
  const verdict = useRef<HTMLDivElement>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    root.current?.focus();
    return () => {
      mounted.current = false;
    };
  }, []);
  const isMarked = result !== null;
  useEffect(() => {
    if (isMarked) verdict.current?.focus();
  }, [isMarked]);
  return { root, verdict, mounted };
}

/** Show hint, which counts for nothing, and Show the solution, which asks first: it marks the card not solved. */
export function TaskHelp({ hint, marked, onGiveUp }: { hint: string; marked: boolean; onGiveUp: () => void }) {
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  // The button pressed leaves the page as the question replaces it, so focus moves with it: to Keep trying, the safe
  // answer, when the question opens, and back to Show the solution on Keep trying. Show it leaves focus to the verdict.
  const keep = useRef<HTMLButtonElement>(null);
  const show = useRef<HTMLButtonElement>(null);
  const back = useRef(false);
  useEffect(() => {
    if (asking) keep.current?.focus();
    else if (back.current) {
      back.current = false;
      show.current?.focus();
    }
  }, [asking]);
  return (
    <>
      <div className="tk-btns">
        <button type="button" className="btn sm" aria-expanded={open} onClick={() => setOpen((h) => !h)}>
          <Icon name="bulb" />
          Show hint
        </button>
        {!(asking && !marked) && (
          <button type="button" className="btn sm" ref={show} onClick={() => setAsking(true)} disabled={marked}>
            <Icon name="sheet" />
            Show the solution
          </button>
        )}
      </div>
      {asking && !marked && (
        <div className="px-confirm" role="group" aria-label="Show the solution?">
          <p>This counts as not solved. Show it?</p>
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              setAsking(false);
              onGiveUp();
            }}
          >
            Show it
          </button>
          <button
            type="button"
            className="btn sm ghost"
            ref={keep}
            onClick={() => {
              back.current = true;
              setAsking(false);
            }}
          >
            Keep trying
          </button>
        </div>
      )}
      {open && (
        <p className="tk-hint">
          <Md text={hint} />
        </p>
      )}
    </>
  );
}

/** The verdict once the card is marked, and the lesson's solution beside it either way. */
export function TaskVerdict({ result, solution, verdict }: { result: CardResult; solution: string; verdict: React.RefObject<HTMLDivElement | null> }) {
  return (
    <div className="px-verdict" tabIndex={-1} ref={verdict}>
      <p>
        <b>{result.correct ? "Solved." : "Not this time."}</b> {result.correct ? "It comes back in a few days." : "You looked at the solution, so it comes back tomorrow."}
      </p>
      <p className="eyebrow">The lesson&apos;s solution</p>
      <pre>
        <code>{solution}</code>
      </pre>
    </div>
  );
}
