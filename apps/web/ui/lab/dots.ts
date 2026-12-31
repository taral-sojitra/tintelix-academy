"use client";

import type { ClassKind, LabResult } from "@tintelix/content/lab";
import type { LabDesign } from "@tintelix/schema";
import { posAt, type Wire } from "@tintelix/stage/geometry";
import { useEffect, useState } from "react";
import type { Dot } from "./LabCanvas";
import { wireOf } from "./wires";

/** One kind of dot: where it travels and how often, as a share of all requests. */
export interface DotRoute {
  /** A class that got through; "fail" for what a part turned away; "backlog" for jobs waiting at the queue. */
  kind: ClassKind | "fail" | "backlog";
  weight: number;
  links: string[];
  /** A failing dot stops at the part that turns it away. */
  stopAt: string | null;
}

/**
 * The dots' routes from a run: each kind of request (the flood and jobs too), split into what got
 * through and what a full part, or a gateway's limit, turned away. Weights share out every dot.
 */
export function dotRoutes(result: LabResult): DotRoute[] {
  if (!result.ok) return [];
  const out: DotRoute[] = [];
  const total = result.classes.reduce((s, c) => s + c.perSec, 0);
  for (const c of result.classes) {
    if (c.servedPerSec > 0) out.push({ kind: c.kind, weight: c.servedPerSec / total, links: c.links, stopAt: null });
    if (c.failedAt && c.perSec - c.servedPerSec > 0 && c.kind === "job") {
      // Workers that fall behind turn nothing away: the jobs wait at the queue.
      const toQueue = c.links[0]!;
      out.push({ kind: "backlog", weight: (c.perSec - c.servedPerSec) / total, links: [toQueue], stopAt: toQueue.split(">")[1]! });
    } else if (c.failedAt && c.perSec - c.servedPerSec > 0) {
      const end = c.links.findIndex((l) => l.split(">")[1] === c.failedAt);
      // A part the dot's wires don't reach (a write's queue, say): the dot stops at the end of its wires.
      const links = end < 0 ? c.links : c.links.slice(0, end + 1);
      out.push({ kind: "fail", weight: (c.perSec - c.servedPerSec) / total, links, stopAt: end < 0 ? links[links.length - 1]!.split(">")[1]! : c.failedAt });
    }
  }
  return out;
}

const RUN_MS = 5000;
const PER_SEC = 14;
const SPEED = 260;
const LINGER = 0.3;

interface Live {
  key: number;
  route: DotRoute;
  wires: Wire[];
  leg: number;
  s: number;
  linger: number;
}

/** Dots along the wires for five seconds after a run; none when `active` is false. */
/** Dots for a run, sent for `forMs` (a few seconds after a challenge run; without end in free build). */
export function useDots(design: LabDesign, result: LabResult | null, runId: number, active: boolean, forMs = RUN_MS): Dot[] {
  const [dots, setDots] = useState<Dot[]>([]);
  useEffect(() => {
    if (!active || !result?.ok) {
      setDots([]);
      return;
    }
    const routes = dotRoutes(result)
      .map((r) => ({ route: r, wires: r.links.map((id) => wireOf(design, { from: id.split(">")[0]!, to: id.split(">")[1]! })) }))
      .filter((r): r is { route: DotRoute; wires: Wire[] } => r.wires.every(Boolean));
    if (!routes.length) return;
    let live: Live[] = [];
    let keys = 0;
    let start = -1;
    let last = 0;
    let owed = 0;
    let frame = 0;
    const pick = () => {
      let u = Math.random();
      for (const r of routes) if ((u -= r.route.weight) < 0) return r;
      return routes[routes.length - 1]!;
    };
    const tick = (now: number) => {
      if (start < 0) start = last = now;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (now - start < forMs) {
        owed += dt * PER_SEC;
        for (; owed >= 1; owed--) {
          const r = pick();
          live.push({ key: ++keys, route: r.route, wires: r.wires, leg: 0, s: 0, linger: LINGER });
        }
      }
      for (const d of live) {
        if (d.leg >= d.wires.length) {
          d.linger -= dt;
          continue;
        }
        d.s += SPEED * dt;
        while (d.leg < d.wires.length && d.s >= d.wires[d.leg]!.len) {
          d.s -= d.wires[d.leg]!.len;
          d.leg++;
        }
      }
      live = live.filter((d) => d.leg < d.wires.length || (d.route.stopAt !== null && d.linger > 0));
      setDots(
        live.map((d) => {
          const w = d.wires[Math.min(d.leg, d.wires.length - 1)]!;
          const [x, y] = posAt(w, d.leg >= d.wires.length ? w.len : d.s);
          return { key: d.key, x, y, kind: d.route.kind };
        }),
      );
      if (now - start < forMs || live.length) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      setDots([]);
    };
  }, [design, result, runId, active, forMs]);
  return dots;
}
