"use client";

import { BOX, DEFAULT_PARTS, PARTS } from "@tintelix/content/lab";
import type { LabDesign, LabPartKind, LabTraffic } from "@tintelix/schema";
import { useId, useRef, useState, type PointerEvent } from "react";
import { Icon } from "../Icon";
import { hasKind } from "./design";
import { capacityLine, KIND_ICON } from "./wires";

interface Props {
  design: LabDesign;
  /** Adds a part at its usual place, or at `at` (world units) when dropped on the canvas. */
  onAdd: (kind: LabPartKind, at?: { x: number; y: number }) => void;
  /** The parts the challenge offers, in order. */
  parts?: LabPartKind[];
  /** The challenge's traffic: workers' capacity depends on its job. */
  traffic?: LabTraffic;
}

/** The parts a design can add: a click adds one at its usual place, a drag drops it on the canvas. */
export function Palette({ design, onAdd, parts = DEFAULT_PARTS, traffic }: Props) {
  const kinds = parts.filter((k) => k !== "users" && k !== "partner");
  const drag = useRef<{ kind: LabPartKind; px: number; py: number; moved: boolean } | null>(null);
  /** The button just dragged: the click a browser may send it after the drop isn't a second add. */
  const suppress = useRef<LabPartKind | null>(null);
  const id = useId();
  const [ghost, setGhost] = useState<{ kind: LabPartKind; x: number; y: number } | null>(null);

  const down = (kind: LabPartKind) => (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || hasKind(design, kind)) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { kind, px: e.clientX, py: e.clientY, moved: false };
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const g = drag.current;
    if (!g) return;
    if (!g.moved && Math.hypot(e.clientX - g.px, e.clientY - g.py) < 6) return;
    g.moved = true;
    setGhost({ kind: g.kind, x: e.clientX, y: e.clientY });
  };
  const up = (e: PointerEvent<HTMLButtonElement>) => {
    const g = drag.current;
    drag.current = null;
    setGhost(null);
    if (!g?.moved) return;
    suppress.current = g.kind;
    // That click, if it comes, comes before any timer; a disabled button gets none at all.
    setTimeout(() => {
      suppress.current = null;
    }, 0);
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    // Only the design being edited takes drops, not the lesson's design drawn for comparison.
    const inner = hit instanceof Element ? hit.closest<HTMLElement>(".lab-inner[data-editable]") : null;
    if (!inner) return;
    const r = inner.getBoundingClientRect();
    const s = Number(inner.dataset.scale) || 1;
    onAdd(g.kind, { x: (e.clientX - r.left) / s - BOX.w / 2, y: (e.clientY - r.top) / s - BOX.h / 2 });
  };
  const cancel = () => {
    drag.current = null;
    setGhost(null);
  };

  return (
    <div className="lab-palette" role="group" aria-label="Add a part">
      {kinds.map((kind) => {
        const there = hasKind(design, kind);
        return (
          <button
            key={kind}
            type="button"
            className="lab-add"
            data-kind={kind}
            aria-describedby={`${id}-${kind}`}
            disabled={there}
            onClick={() => {
              if (suppress.current === kind) suppress.current = null;
              else onAdd(kind);
            }}
            onPointerDown={down(kind)}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={cancel}
          >
            <span className={`tx-tile sm k-${kind}`}>
              <Icon name={KIND_ICON[kind]} />
            </span>
            <span className="lab-add-text">
              <b>{PARTS[kind].name}</b>
              {/* Read as the button's description, not its name: a voice user says the part's name, which is what the button shows first. */}
              <span id={`${id}-${kind}`} className="lab-add-note" aria-hidden="true">
                {there ? "On the canvas" : capacityLine(kind, traffic)}
              </span>
            </span>
          </button>
        );
      })}
      {ghost && (
        <span className="lab-ghost" aria-hidden="true" style={{ left: ghost.x, top: ghost.y }}>
          <span className={`tx-tile sm k-${ghost.kind}`}>
            <Icon name={KIND_ICON[ghost.kind]} />
          </span>
          {PARTS[ghost.kind].name}
        </span>
      )}
    </div>
  );
}
