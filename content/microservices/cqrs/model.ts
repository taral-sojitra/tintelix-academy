import type { Model } from "@tintelix/schema";

const fin = (v: number | undefined, d: number) => (v !== undefined && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Tables the My orders page joins: orders, order_items, products, customers. */
const JOIN_TABLES = 4;
/** One view's join on the write model. */
const JOIN_MS = 40;
/** One view's lookup in the read model: a row per order, found by customer id. */
const READ_MS = 2;
/** Read models fed from the events: My orders and the ops dashboard. */
const READ_MODELS = 2;
/** Shoppers open My orders at moments spread evenly over this window after ordering. */
const LOOK_MS = 2000;

/**
 * CQRS. Orders' normalized write model also serves the My orders page through a 4-table join, `viewsPerMin` times
 * a minute. Splitting commands from queries gives the page a read model shaped like it, fed by events through a
 * projector that applies each one `lagMs` after the write, so some shoppers look before their order lands, until
 * the page shows the write's own answer. Modes: 0 one model, 1 split, 2 projections, 3 lag, 4 read your own writes.
 */
export const cqrsModel: Model = {
  defaults: { ordersPerMin: 40, viewsPerMin: 6000, lagMs: 500, mode: 0 },
  run(i) {
    const ordersPerMin = clamp(fin(i.ordersPerMin, 40), 1, 100_000);
    const viewsPerMin = clamp(fin(i.viewsPerMin, 6000), 0, 10_000_000);
    const lagMs = clamp(fin(i.lagMs, 500), 0, 60_000);
    const mode = clamp(Math.round(fin(i.mode, 0)), 0, 4);
    const joinSec = (viewsPerMin * JOIN_MS) / 1000;
    const missingPct = Math.round(Math.min(100, (lagMs / LOOK_MS) * 100) * 10) / 10;
    return {
      mode,
      cqrsStage: mode,
      ordersPerMin,
      viewsPerMin,
      lagMs,
      joinTables: JOIN_TABLES,
      joinMs: JOIN_MS,
      readMs: READ_MS,
      readRatio: Math.round(viewsPerMin / ordersPerMin),
      joinSec,
      joinCores: Math.round((joinSec / 60) * 10) / 10,
      readSec: (viewsPerMin * READ_MS) / 1000,
      readModels: READ_MODELS,
      lookSec: LOOK_MS / 1000,
      missingPct,
      missingPerMin: Math.round((ordersPerMin * missingPct) / 100),
      exampleReadMs: Math.round(lagMs / 2),
      missingFixedPct: 0,
    };
  },
};
