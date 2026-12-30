"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { dsaCode, getDsaLesson } from "@tintelix/content";
import { parseListing, trace } from "@tintelix/dsa";
import { createStructureScene, type StructureScene } from "@tintelix/stage";
import type { Store } from "@tintelix/store";
import { CodePanel, type Lang } from "../dsa/CodePanel";
import type { SessionCard } from "./data";
import type { CardResult } from "./QuestionCard";
import { useTaskCardFocus } from "./TaskParts";

const LANGS: { id: Lang; label: string }[] = [
  { id: "ts", label: "TypeScript" },
  { id: "py", label: "Python" },
];

/** A value as the shown language writes it: null or None, true or True, objects as TypeScript objects or Python dicts. */
export function literal(v: unknown, lang: Lang): string {
  const py = lang === "py";
  if (v === null || v === undefined) return py ? "None" : "null";
  if (typeof v === "boolean") return py ? (v ? "True" : "False") : String(v);
  if (typeof v === "string") return py ? `'${v}'` : JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map((x) => literal(x, lang)).join(", ")}]`;
  if (typeof v === "object") {
    const parts = Object.entries(v as Record<string, unknown>).map(([k, x]) => `${py ? `'${k}'` : k}: ${literal(x, lang)}`);
    return py ? `{${parts.join(", ")}}` : `{ ${parts.join(", ")} }`;
  }
  return String(v);
}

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
  const last = buggy.frames.length - 1;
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

  const [at, setAt] = useState(firstBad);
  const frame = buggy.frames[at]!;
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<StructureScene | null>(null);
  // The picture appears with the run, once the learner has answered.
  useEffect(() => {
    if (!answered || !stage.current) return;
    scene.current = createStructureScene(stage.current);
    return () => {
      scene.current?.destroy();
      scene.current = null;
    };
  }, [answered]);
  useEffect(() => {
    scene.current?.render(frame, { counter: lesson.counter });
  }, [frame, lesson.counter, answered]);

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
          <section className="px-bug-run" aria-label="The buggy run">
            <span className="eyebrow">Watch it go wrong</span>
            <div className="px-dsa-stage">
              <div ref={stage} className="dsa-scene" data-frame={at} data-site={frame.site} />
            </div>
            <p className="dsa-note" aria-live="polite">
              {frame.note}
            </p>
            <div className="px-bug-steps">
              {/* Named apart from the session's Next, which moves to the next card. */}
              <button type="button" className="btn sm" aria-label="Back a move" disabled={at === 0} onClick={() => setAt(at - 1)}>
                Back
              </button>
              <span className="px-bug-at">
                Move {at + 1} of {last + 1}
              </span>
              <button type="button" className="btn sm" aria-label="Next move" disabled={at === last} onClick={() => setAt(at + 1)}>
                Next
              </button>
              <button type="button" className="btn sm" disabled={at === last} onClick={() => setAt(last)}>
                To the end
              </button>
            </div>
            {at === last && (
              <p className="px-bug-end">
                {buggy.stopped ? (
                  "Stopped after 400 moves: this would never finish."
                ) : (
                  <>
                    It returns <code>{literal(buggy.result, lang)}</code>; the right answer is <code>{literal(expected, lang)}</code>.
                  </>
                )}
              </p>
            )}
            <CodePanel listing={listing} lit={listing.sites[frame.site] ?? []} lang={lang} onLang={chooseLang} />
          </section>
        </>
      )}
    </article>
  );
}
