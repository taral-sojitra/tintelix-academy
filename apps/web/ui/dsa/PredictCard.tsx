"use client";

import { useEffect, useRef, useState } from "react";
import type { DsaPredict } from "@tintelix/schema";
import { Icon } from "../Icon";

/** Glues a dash between numbers to them with word joiners, so "8–10" never breaks across two lines. */
const keepRanges = (text: string) => text.replace(/(\d)–(?=\d)/g, "$1\u2060–\u2060");

/** Asks before the move plays. Until the learner picks, playback and Next stay locked. */
export function PredictCard({ predict, chosen, open, onPick }: { predict: DsaPredict; chosen: number | undefined; open: boolean; onPick: (i: number) => void }) {
  const verdict = useRef<HTMLParagraphElement>(null);
  /** Set by a pick here, so a card that opens already answered (a step visited before) leaves focus alone. */
  const [picked, setPicked] = useState(false);
  // The picked button turns itself off, which would drop keyboard focus; hand it to the verdict instead.
  useEffect(() => {
    if (picked && chosen !== undefined) verdict.current?.focus();
  }, [picked, chosen]);
  if (chosen === undefined && !open) return null;
  const right = chosen === predict.answer;
  return (
    <section className={`dsa-predict${chosen === undefined ? " ask" : right ? " right" : " wrong"}`} aria-live="polite">
      <span className="eyebrow">
        <Icon name="target" />
        Predict the next move
      </span>
      <p className="q">{keepRanges(predict.ask)}</p>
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
            aria-label={o}
          >
            {keepRanges(o)}
          </button>
        ))}
      </div>
      {chosen !== undefined && <p className="verdict" ref={verdict} tabIndex={-1}>{right ? `Right: ${predict.options[predict.answer]}.` : `Not quite: it's ${predict.options[predict.answer]}. Watch it play.`}</p>}
    </section>
  );
}
