"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "../Icon";
import { Md } from "./Md";

/** The parts of a step's question this card shows; SQL and API steps both have them. */
export interface Prediction {
  ask: string;
  options: string[];
  answer: number;
  why: string;
}

/** A walkthrough step's question. The panels with the answer stay covered until a pick; then the right answer and why. */
export function StepPredict({ predict, chosen, onPick }: { predict: Prediction; chosen: number | undefined; onPick: (i: number) => void }) {
  const verdict = useRef<HTMLParagraphElement>(null);
  /** Set by a pick here, so returning to an answered step leaves focus alone. */
  const [picked, setPicked] = useState(false);
  // The picked button turns itself off, which would drop keyboard focus; hand it to the verdict instead.
  useEffect(() => {
    if (picked && chosen !== undefined) verdict.current?.focus();
  }, [picked, chosen]);
  const right = chosen === predict.answer;
  return (
    <section className={`walk-predict${chosen === undefined ? " ask" : right ? " right" : " wrong"}`}>
      <span className="eyebrow">
        <Icon name="target" />
        Predict
      </span>
      <p className="q">
        <Md text={predict.ask} />
      </p>
      <div className="opts">
        {predict.options.map((o, i) => (
          <button
            key={o}
            type="button"
            className={`btn sm${chosen !== undefined && i === predict.answer ? " ans" : ""}${chosen === i && !right ? " miss" : ""}`}
            disabled={chosen !== undefined}
            onClick={() => {
              setPicked(true);
              onPick(i);
            }}
          >
            {o}
          </button>
        ))}
      </div>
      {chosen !== undefined && (
        <p className="walk-verdict" ref={verdict} tabIndex={-1}>
          <b>{right ? "Right." : `Not quite: it's ${predict.options[predict.answer]}.`}</b> <Md text={predict.why} />
        </p>
      )}
    </section>
  );
}
