"use client";

import { useEffect, useRef, useState } from "react";
import type { Listing } from "@tintelix/dsa";

export type Lang = "ts" | "py";
const LANGS: { id: Lang; label: string }[] = [
  { id: "ts", label: "TypeScript" },
  { id: "py", label: "Python" },
];

/** Lines kept either side of the running one when a phone folds the listing: nine lines in all. */
const AROUND = 4;

/** Which lines a phone keeps: four either side of the lit run, or the first nine when nothing is lit. */
function nearLines(count: number, lit: number[]): [number, number] {
  if (!lit.length) return [1, Math.min(count, AROUND * 2 + 1)];
  return [Math.max(1, Math.min(...lit) - AROUND), Math.min(count, Math.max(...lit) + AROUND)];
}

/**
 * The listing with the line that just ran lit, and a TypeScript | Python toggle. On phones it folds to the
 * nine lines around the running line. During a prediction it's covered, since the code can give the answer away.
 */
export function CodePanel({
  listing,
  lit,
  lang,
  onLang,
  covered = false,
  onReveal,
}: {
  listing: Listing;
  lit: number[];
  lang: Lang;
  onLang: (l: Lang) => void;
  covered?: boolean;
  onReveal?: () => void;
}) {
  const ref = useRef<HTMLOListElement>(null);
  const [all, setAll] = useState(false);
  const shown = covered ? [] : lit;
  const [from, to] = nearLines(listing.lines.length, shown);
  const folds = listing.lines.length > AROUND * 2 + 1;
  useEffect(() => {
    const line = ref.current?.querySelector<HTMLElement>("li.lit");
    const box = ref.current?.parentElement;
    if (!line || !box) return;
    // Measured against the scrolling box itself: offsetTop counts from the nearest positioned ancestor, which isn't the box.
    const offset = line.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    box.scrollTop = Math.max(0, offset - box.clientHeight / 2 + line.clientHeight / 2);
    // `covered` too: revealing the code puts the lit line back, and the box must scroll to it.
  }, [lit, lang, all, covered]);
  return (
    <section className={`dsa-code${all ? " all" : ""}${covered ? " covered" : ""}`} aria-label="Code">
      <div className="dsa-code-head">
        <span className="eyebrow">Code</span>
        <div className="seg" role="group" aria-label="Language">
          {LANGS.map((l) => (
            <button key={l.id} type="button" className={lang === l.id ? "on" : ""} aria-pressed={lang === l.id} onClick={() => onLang(l.id)}>
              {l.label}
            </button>
          ))}
        </div>
      </div>
      <div className="dsa-code-wrap">
        {/* Wide code scrolls sideways; as a focusable region a keyboard user can scroll it with the arrow keys. */}
        <div className="dsa-code-body" inert={covered || undefined} role="region" aria-label="Code listing" tabIndex={covered ? -1 : 0}>
          <ol ref={ref}>
            {listing.lines.map((line, i) => {
              const n = i + 1;
              const on = shown.includes(n);
              const far = n < from || n > to;
              return (
                <li key={i} data-n={n} className={[on && "lit", far && "far"].filter(Boolean).join(" ") || undefined} aria-current={on ? "true" : undefined}>
                  <code>{line || " "}</code>
                </li>
              );
            })}
          </ol>
        </div>
        {covered && (
          <div className="dsa-code-cover">
            <p>Answer first: the code can give it away.</p>
            <button type="button" className="btn sm" onClick={onReveal}>
              Show the code
            </button>
          </div>
        )}
      </div>
      {folds && !covered && (
        <button type="button" className="dsa-code-fold" aria-expanded={all} onClick={() => setAll((a) => !a)}>
          {all ? "Show the lines around the running one" : `Show all ${listing.lines.length} lines`}
        </button>
      )}
    </section>
  );
}
