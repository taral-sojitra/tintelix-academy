"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Listing } from "@tintelix/dsa";
import type { Frame } from "@tintelix/schema";
import { createStructureScene, type StructureScene } from "@tintelix/stage";
import { CodePanel, type Lang } from "../dsa/CodePanel";

/**
 * A run played on the lesson's picture, a move at a time: the structure scene, the move's note, Back, Next and To the
 * end, what came of it on the last move, and the code with the line that ran lit. The bug card plays its buggy run from
 * the move that goes wrong; the guided solve plays its test from the start.
 */
export function RunPlayer({
  frames,
  start,
  counter,
  listing,
  lang,
  onLang,
  eyebrow,
  end,
  className,
  endClassName,
  label,
}: {
  frames: Frame[];
  /** The move it opens on. */
  start: number;
  /** The lesson's counter, drawn on the scene. */
  counter: string;
  listing: Listing;
  lang: Lang;
  onLang: (l: Lang) => void;
  eyebrow: string;
  /** What came of the run, shown on its last move. */
  end: ReactNode;
  className: string;
  endClassName: string;
  label: string;
}) {
  const last = frames.length - 1;
  const [at, setAt] = useState(start);
  const frame = frames[at]!;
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
  // A new move is drawn over the last, so what changed animates.
  useEffect(() => {
    scene.current?.render(frame, { counter });
  }, [frame, counter]);
  return (
    <section className={className} aria-label={label}>
      <span className="eyebrow">{eyebrow}</span>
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
      {at === last && <p className={endClassName}>{end}</p>}
      <CodePanel listing={listing} lit={listing.sites[frame.site] ?? []} lang={lang} onLang={onLang} />
    </section>
  );
}
