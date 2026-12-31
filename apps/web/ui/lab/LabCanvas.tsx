"use client";

import { BOX, linkProblem, PARTS, WORLD, type PartLoad } from "@tintelix/content/lab";
import type { LabDesign, LabPart, LabTraffic } from "@tintelix/schema";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Icon } from "../Icon";
import { movePart, toggleLink } from "./design";
import { boxSubs, busyLevel, busyText, hasMachines, KIND_ICON, linkId, outPoint, pathOf, totalMachines, wireOf } from "./wires";

export interface Dot {
  key: number;
  x: number;
  y: number;
  kind: string;
}

interface Props {
  design: LabDesign;
  selected?: string | null;
  onSelect?: (id: string | null) => void;
  /** `dragging` is true for each move of a box being dragged; `onDragEnd` follows when it's let go. */
  onChange?: (d: LabDesign, dragging?: boolean) => void;
  onDragEnd?: () => void;
  /** Why a dragged link isn't allowed. */
  onProblem?: (message: string) => void;
  loads?: Record<string, PartLoad> | null;
  dots?: Dot[];
  readOnly?: boolean;
  /** Under Users' name: the traffic. */
  usersNote?: string;
  /** The challenge's traffic, for the partner's time. */
  traffic?: LabTraffic;
  label: string;
}

/** Below this the canvas stops shrinking and scrolls sideways instead. */
const MIN_SCALE = 0.7;
const STEP = 10;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };

type Grab = { kind: "move"; id: string; px: number; py: number; x0: number; y0: number; moved?: boolean } | { kind: "link"; from: string };

/** The design as boxes on a 1,120 × 420 canvas, with wires between them. */
export function LabCanvas({ design, selected = null, onSelect, onChange, onDragEnd, onProblem, loads, dots, readOnly = false, usersNote, traffic, label }: Props) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const latest = useRef(design);
  const grab = useRef<Grab | null>(null);
  const [scale, setScale] = useState(1);
  const [rubber, setRubber] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const arrow = `lab-arrow-${useId().replace(/:/g, "")}`;

  useEffect(() => {
    latest.current = design;
  }, [design]);

  useLayoutEffect(() => {
    const el = outer.current;
    if (!el) return;
    const fit = () => setScale(Math.max(MIN_SCALE, Math.min(1, (el.clientWidth || WORLD.w) / WORLD.w)));
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const world = (clientX: number, clientY: number): [number, number] => {
    const r = inner.current?.getBoundingClientRect();
    return r ? [(clientX - r.left) / scale, (clientY - r.top) / scale] : [0, 0];
  };

  const startMove = (p: LabPart) => (e: PointerEvent<HTMLElement>) => {
    if (readOnly || e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    grab.current = { kind: "move", id: p.id, px: e.clientX, py: e.clientY, x0: p.x, y0: p.y };
  };
  const startLink = (p: LabPart) => (e: PointerEvent<HTMLElement>) => {
    if (readOnly || e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    grab.current = { kind: "link", from: p.id };
    const [x, y] = outPoint(p);
    setRubber({ x1: x, y1: y, x2: x, y2: y });
  };
  const onMove = (e: PointerEvent<HTMLElement>) => {
    const g = grab.current;
    if (!g) return;
    if (g.kind === "move") {
      const dx = (e.clientX - g.px) / scale;
      const dy = (e.clientY - g.py) / scale;
      if (Math.abs(dx) + Math.abs(dy) < 3) return;
      g.moved = true;
      onChange?.(movePart(latest.current, g.id, g.x0 + dx, g.y0 + dy), true);
    } else {
      const [x, y] = world(e.clientX, e.clientY);
      setRubber((r) => (r ? { ...r, x2: x, y2: y } : r));
    }
  };
  const onUp = (e: PointerEvent<HTMLElement>) => {
    const g = grab.current;
    grab.current = null;
    setRubber(null);
    if (g?.kind === "move" && g.moved) onDragEnd?.();
    if (g?.kind !== "link") return;
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const target = hit instanceof Element ? hit.closest<HTMLElement>(".lab-box") : null;
    // Only a box on this canvas: the lesson's design below has boxes with the same names.
    const to = target && inner.current?.contains(target) ? target.dataset.part : undefined;
    if (!to || to === g.from) return;
    const d = latest.current;
    if (d.links.some((l) => l.from === g.from && l.to === to)) return;
    const problem = linkProblem(d, g.from, to);
    if (problem) onProblem?.(problem);
    else onChange?.(toggleLink(d, g.from, to));
  };
  const onCancel = () => {
    grab.current = null;
    setRubber(null);
  };
  const onKey = (p: LabPart) => (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "Escape" && selected === p.id) {
      onSelect?.(null);
      return;
    }
    const step = ARROWS[e.key];
    if (!step || selected !== p.id) return;
    e.preventDefault();
    onChange?.(movePart(latest.current, p.id, p.x + step[0], p.y + step[1]));
  };

  /** Read as one phrase: "App server, 5 machines, 79% busy". */
  const boxLabel = (p: LabPart) => {
    const load = loads?.[p.id];
    const n = totalMachines(p);
    const shards = p.kind === "db" && (p.shards ?? 1) > 1 ? ` in ${p.shards} shards` : "";
    const machines = hasMachines(p.kind) ? `, ${n} ${n === 1 ? "machine" : "machines"}${shards}` : "";
    // Shards are already said with the machines.
    const subs = boxSubs(p, traffic)
      .filter((x) => !x.endsWith(" shards"))
      .map((x) => `, ${x[0]!.toLowerCase()}${x.slice(1)}`)
      .join("");
    return `${PARTS[p.kind].name}${machines}${subs}${load ? `, ${busyText(load)}` : ""}`;
  };

  /** What a box shows. In a button, it is drawn for the eye only: the button's hidden label says it all once. */
  const boxBody = (p: LabPart, drawnOnly = false) => {
    const info = PARTS[p.kind];
    const load = loads?.[p.id];
    return (
      <>
        <span className="lab-tilewrap" aria-hidden={drawnOnly || undefined}>
          <span className={`tx-tile sm k-${p.kind}`}>
            <Icon name={KIND_ICON[p.kind]} />
          </span>
          {/* How many machines the box stands for, as a badge on its tile so the name has room. */}
          {hasMachines(p.kind) && <span className="lab-count">×{totalMachines(p)}</span>}
        </span>
        <span className="lab-box-text" aria-hidden={drawnOnly || undefined}>
          <span className="lab-name">
            <b>{info.name}</b>
          </span>
          {p.kind === "users" && usersNote && <span className="lab-sub">{usersNote}</span>}
          {boxSubs(p, traffic).map((x) => (
            <span key={x} className="lab-sub">
              {x}
            </span>
          ))}
          {load && <span className={`lab-busy busy-${load.onPath && p.kind !== "partner" ? busyLevel(load.busy) : "off"}`}>{busyText(load)}</span>}
        </span>
      </>
    );
  };

  return (
    <div className="lab-canvas" ref={outer} role="group" aria-label={label}>
      <div className="lab-world" style={{ width: WORLD.w * scale, height: WORLD.h * scale }}>
        <div className="lab-inner" ref={inner} data-scale={scale} data-editable={readOnly ? undefined : "true"} style={{ width: WORLD.w, height: WORLD.h, transform: `scale(${scale})` }}>
          <svg className="lab-wires" viewBox={`0 0 ${WORLD.w} ${WORLD.h}`} width={WORLD.w} height={WORLD.h} aria-hidden="true">
            <defs>
              <marker id={arrow} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0 0L10 5L0 10z" className="lab-arrowhead" />
              </marker>
            </defs>
            {design.links.map((l) => {
              const w = wireOf(design, l);
              return w && <path key={linkId(l)} className="lab-wire" data-link={linkId(l)} d={pathOf(w.pts)} markerEnd={`url(#${arrow})`} />;
            })}
            {rubber && <line className="lab-rubber" x1={rubber.x1} y1={rubber.y1} x2={rubber.x2} y2={rubber.y2} />}
            {dots?.map((d) => <circle key={d.key} className={`lab-dot d-${d.kind}`} cx={d.x} cy={d.y} r={5} />)}
          </svg>
          {design.parts.map((p) => {
            const style = { left: p.x, top: p.y, width: BOX.w, height: BOX.h };
            if (readOnly)
              return (
                <div key={p.id} className={`lab-box k-${p.kind}`} data-part={p.id} style={style}>
                  {boxBody(p)}
                </div>
              );
            return (
              <button
                key={p.id}
                type="button"
                className={`lab-box k-${p.kind}${selected === p.id ? " on" : ""}`}
                data-part={p.id}
                style={style}
                aria-pressed={selected === p.id}
                onClick={() => onSelect?.(p.id)}
                onKeyDown={onKey(p)}
                onPointerDown={startMove(p)}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onCancel}
              >
                {/* One name that starts with the part, as a voice user would say it; the drawing is for the eye only. */}
                <span className="sr-only">{boxLabel(p)}</span>
                {boxBody(p, true)}
              </button>
            );
          })}
          {!readOnly &&
            design.parts
              .filter((p) => PARTS[p.kind].sendsTo.length)
              .map((p) => (
                <span
                  key={p.id}
                  className="lab-handle"
                  data-handle={p.id}
                  aria-hidden="true"
                  title={`Drag to connect ${PARTS[p.kind].noun}`}
                  style={{ left: p.x + BOX.w - 9, top: p.y + BOX.h / 2 - 9 }}
                  onPointerDown={startLink(p)}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  onPointerCancel={onCancel}
                />
              ))}
        </div>
      </div>
    </div>
  );
}
