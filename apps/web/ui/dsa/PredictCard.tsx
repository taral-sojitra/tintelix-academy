import { useMemo } from "react";
import type { DsaPredict } from "@tintelix/schema";
import { optionOrder } from "../practice/order";
import { Icon } from "../Icon";

/** Glues a dash between numbers to them with word joiners, so "8–10" never breaks across two lines. */
const keepRanges = (text: string) => text.replace(/(\d)–(?=\d)/g, "$1\u2060–\u2060");

/** Asks before the move plays. Until the learner picks, playback and Next stay locked. */
export function PredictCard({ predict, seed, chosen, open, onPick }: { predict: DsaPredict; seed: string; chosen: number | undefined; open: boolean; onPick: (i: number) => void }) {
  // Every DSA prediction lists its answer first: shown in an order of its own (fixed per question), the top button
  // isn't always right. Picks are still the option's own index.
  const order = useMemo(() => optionOrder(predict.options.length, seed), [predict.options.length, seed]);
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
        {order.map((i) => [predict.options[i]!, i] as const).map(([o, i]) => (
          <button
            key={o}
            type="button"
            className={`btn sm${chosen !== undefined && i === predict.answer ? " ans" : ""}${chosen === i && !right ? " miss" : ""}`}
            disabled={chosen !== undefined}
            onClick={() => onPick(i)}
            aria-label={o}
          >
            {keepRanges(o)}
          </button>
        ))}
      </div>
      {chosen !== undefined && <p className="verdict">{right ? `Right: ${predict.options[predict.answer]}.` : `Not quite: it's ${predict.options[predict.answer]}. Watch it play.`}</p>}
    </section>
  );
}
