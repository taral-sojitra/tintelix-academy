"use client";

import { useEffect, useMemo, useState } from "react";
import { dsaCode, getDsaLesson } from "@tintelix/content";
import { parseListing, trace } from "@tintelix/dsa";
import type { Store } from "@tintelix/store";
import type { Lang } from "../dsa/CodePanel";
import type { SessionCard } from "./data";
import type { CardResult } from "./QuestionCard";
import { literal } from "./literal";
import { RunPlayer } from "./RunPlayer";
import { useTaskCardFocus } from "./TaskParts";

const LANGS: { id: Lang; label: string }[] = [
  { id: "ts", label: "TypeScript" },
  { id: "py", label: "Python" },
];

export { literal } from "./literal";

/**
 * Find the bug: a lesson's code with one line changed. The learner taps the line they think is wrong; then the card says
 * which it was, shows the fix and why, and plays the buggy run on the lesson's picture from its first move on that line,
 * to where it returns a wrong answer or stops at the frame limit. ReviewSession loads this file only when a bug card comes up.
 */
export default function DsaBugCard({
  card,
  store,
  result,
  onAnswer,
}: {
  card: SessionCard;
  /** The session's store, for the learner's language. */
  store: Store;
  result: CardResult | null;
  /** The tapped line, as "<lang>:<line>". */
  onAnswer: (answer: string) => void;
  /** For the stand-in ReviewSession shows when this card's code can't load. */
  onSkip?: () => void;
}) {
  if (card.content.kind !== "bug") throw new Error(`DsaBugCard needs a Find the bug card, not ${card.content.kind}`);
  const c = card.content.bug;
  const lesson = getDsaLesson(c.slug)!;
  const buggy = useMemo(() => trace(c.algo, structuredClone(c.input)), [c]);
  const expected = useMemo(() => trace(dsaCode[c.slug]!.algos[lesson.runs[c.run]!.algo]!, structuredClone(c.input)).result, [c, lesson]);
  const firstBad = Math.max(0, buggy.frames.findIndex((f) => f.site === "bad"));
  const answered = result !== null;

  // The learner's language, as the lesson pages keep it.
  const [lang, setLang] = useState<Lang>("ts");
  useEffect(() => {
    let live = true;
    void store.getPref<string>("dsa.lang", "ts").then((l) => live && setLang(l === "py" ? "py" : "ts"));
    return () => {
      live = false;
    };
  }, [store]);
  const chooseLang = (l: Lang) => {
    setLang(l);
    void store.setPref("dsa.lang", l);
  };
  const listing = useMemo(() => parseListing(c.listings[lang], lang), [c, lang]);
  const line = c.lines[lang];

  const { root, verdict } = useTaskCardFocus(result);
  // The line the learner tapped, in the language they tapped it in: its text, since its number belongs to that language.
  const [pickedLang, pickedLine] = typeof result?.answer === "string" ? result.answer.split(":") : [];
  const picked = pickedLang === "ts" || pickedLang === "py" ? parseListing(c.listings[pickedLang], pickedLang).lines[Number(pickedLine) - 1]?.trim() : undefined;
  const langs = (
    <div className="seg" role="group" aria-label="Language">
      {LANGS.map((l) => (
        <button key={l.id} type="button" className={lang === l.id ? "on" : ""} aria-pressed={lang === l.id} onClick={() => chooseLang(l.id)}>
          {l.label}
        </button>
      ))}
    </div>
  );
  return (
    <article ref={root} tabIndex={-1} className={`px-card px-dsa px-bug${answered ? (result.correct ? " right" : " wrong") : ""}`} aria-label="Find the bug card">
      <span className="eyebrow">
        {card.subject} · {card.topic}
      </span>
      <h3>Find the bug</h3>
      <p className="px-q">{c.prompt}</p>
      <p className="px-dsa-run">
        On {c.label} it should return <code>{literal(expected, lang)}</code>.
      </p>
      {!answered ? (
        <section className="dsa-code px-bug-pick" aria-label="Code">
          <div className="dsa-code-head">
            <span className="eyebrow">One line is wrong: tap it</span>
            {langs}
          </div>
          <ol>
            {listing.lines.map((text, i) =>
              text.trim() ? (
                <li key={i} data-n={i + 1}>
                  <button type="button" className="px-line" aria-label={`Line ${i + 1}: ${text.trim()}`} onClick={() => onAnswer(`${lang}:${i + 1}`)}>
                    <code>{text}</code>
                  </button>
                </li>
              ) : (
                <li key={i} data-n={i + 1} aria-hidden="true">
                  <code> </code>
                </li>
              ),
            )}
          </ol>
        </section>
      ) : (
        <>
          <div ref={verdict} tabIndex={-1} className="px-verdict">
            <b>{result.correct ? `Right: line ${line.bad}.` : `Not quite: it's line ${line.bad}.`}</b>
            {!result.correct && picked && (
              <>
                {" "}
                {/* Numbered, since two lines can read the same; the number is the tapped language's, so it's named once switched. */}
                You picked line {pickedLine}
                {pickedLang === lang ? "" : ` in ${LANGS.find((l) => l.id === pickedLang)!.label}`}: <code>{picked}</code>.
              </>
            )}
            <div className="px-bug-fix" aria-label="The fix">
              <del>{line.wrong}</del>
              <ins>{line.right}</ins>
            </div>
            <p>{c.why}</p>
          </div>
          <RunPlayer
            frames={buggy.frames}
            start={firstBad}
            counter={lesson.counter}
            listing={listing}
            lang={lang}
            onLang={chooseLang}
            eyebrow="Watch it go wrong"
            className="px-bug-run"
            endClassName="px-bug-end"
            label="The buggy run"
            end={
              buggy.stopped ? (
                "Stopped after 400 moves: this would never finish."
              ) : (
                <>
                  It returns <code>{literal(buggy.result, lang)}</code>; the right answer is <code>{literal(expected, lang)}</code>.
                </>
              )
            }
          />
        </>
      )}
    </article>
  );
}
