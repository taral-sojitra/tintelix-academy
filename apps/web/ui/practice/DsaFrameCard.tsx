"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { dsaCode, getDsaLesson } from "@tintelix/content";
import { parseListing, resolveAnchor, trace } from "@tintelix/dsa";
import { createStructureScene, type StructureScene } from "@tintelix/stage";
import type { Store } from "@tintelix/store";
import { CodePanel, type Lang } from "../dsa/CodePanel";
import type { SessionCard } from "./data";
import type { CardResult } from "./QuestionCard";
import { optionOrder } from "./order";
import { useTaskCardFocus } from "./TaskParts";

/**
 * A DSA prediction on its paused frame: the run is traced here, as the lesson page traces it, and the structure scene
 * stops on the frame the lesson stops on, with the move that led there. The code is covered until the learner answers,
 * as in the lesson, since it can give the answer away. An answer plays the next move: the picture moves on, the next
 * line lights, and that move's note says what happened. ReviewSession loads this file only when a DSA card comes up.
 */
export default function DsaFrameCard({
  card,
  store,
  day,
  result,
  onAnswer,
}: {
  card: SessionCard;
  /** The session's store, for the learner's language. */
  store: Store;
  /** Seeds the options' order with the card, as bank questions are: the same all day, different the next. */
  day: string;
  result: CardResult | null;
  onAnswer: (answer: number) => void;
  /** For the stand-in ReviewSession shows when this card's code can't load. */
  onSkip?: () => void;
}) {
  if (card.content.kind !== "dsa") throw new Error(`DsaFrameCard needs a DSA prediction card, not ${card.content.kind}`);
  const c = card.content.dsa;
  const lesson = getDsaLesson(c.slug)!;
  const code = dsaCode[c.slug]!;
  const run = lesson.runs[c.run]!;
  const preset = lesson.presets.find((p) => p.id === c.preset)!;
  const frames = useMemo(() => trace(code.algos[run.algo]!, preset.input).frames, [code, run.algo, preset.input]);
  const at = resolveAnchor(frames, c.at) ?? 0;
  const answered = result !== null;
  const shown = answered ? Math.min(at + 1, frames.length - 1) : at;
  const frame = frames[shown]!;

  // The learner's language, as the lesson pages keep it.
  const [lang, setLang] = useState<Lang>("ts");
  useEffect(() => {
    let live = true;
    // A kept value that isn't a language the listings have falls back to TypeScript, as the lesson does.
    void store.getPref<string>("dsa.lang", "ts").then((l) => live && setLang(l === "py" ? "py" : "ts"));
    return () => {
      live = false;
    };
  }, [store]);
  const chooseLang = (l: Lang) => {
    setLang(l);
    void store.setPref("dsa.lang", l);
  };
  const listing = useMemo(() => parseListing(code.listings[run.listing]![lang], lang), [code, run.listing, lang]);
  const lit = listing.sites[frame.site] ?? [];
  const [peeked, setPeeked] = useState(false);

  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<StructureScene | null>(null);
  useEffect(() => {
    if (!stage.current) return;
    scene.current = createStructureScene(stage.current);
    return () => {
      scene.current?.destroy();
      scene.current = null;
    };
  }, []);
  // A new frame is drawn over the last, so what moved animates: the answer's move plays.
  useEffect(() => {
    scene.current?.render(frame, { counter: lesson.counter });
  }, [frame, lesson.counter]);

  // Every DSA prediction lists its answer first, so the options are shuffled as bank options are.
  const [order] = useState(() => optionOrder(c.options.length, `${card.id}:${day}`));
  const next = frames[Math.min(at + 1, frames.length - 1)]!;
  const { root, verdict } = useTaskCardFocus(result);
  const right = c.options[c.answer]!;
  return (
    <article ref={root} tabIndex={-1} className={`px-card px-dsa${answered ? (result.correct ? " right" : " wrong") : ""}`} aria-label="Prediction card">
      <span className="eyebrow">
        {card.subject} · {card.topic}
      </span>
      <h3>{c.title}</h3>
      {/* A run's name can name the tool the question asks for, so it shows once answered. */}
      <p className="px-dsa-run">{answered ? `${run.label} on ${preset.label}` : `On ${preset.label}`}</p>
      <div className="px-dsa-stage">
        <div ref={stage} className="dsa-scene" data-frame={shown} data-site={frame.site} />
      </div>
      <p className="dsa-note" aria-live="polite">
        {frame.note}
      </p>
      <CodePanel listing={listing} lit={lit} lang={lang} onLang={chooseLang} covered={!answered && !peeked} onReveal={() => setPeeked(true)} />
      <section className="px-dsa-q" aria-label="Predict the next move">
        <span className="eyebrow">Predict the next move</span>
        <p className="px-q">{c.ask}</p>
        <div className="px-opts">
          {order.map((i) => [c.options[i]!, i] as const).map(([o, i]) => (
            <button
              key={o}
              type="button"
              className={`btn${answered && i === c.answer ? " ans" : ""}${answered && result.answer === i && !result.correct ? " miss" : ""}`}
              disabled={answered}
              onClick={() => onAnswer(i)}
            >
              {o}
            </button>
          ))}
        </div>
        {answered && (
          <div ref={verdict} tabIndex={-1} className="px-verdict">
            <b>{result.correct ? `Right: ${right}.` : `Not quite: it's ${right}.`}</b> {/* The move plays above; on a phone that's off-screen by now. */}
            Next move: {next.note}
          </div>
        )}
      </section>
    </article>
  );
}
