import type { Model } from "@tintelix/schema";

const fin = (v: number | undefined, d: number) => (v !== undefined && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** One query against the shared database, joining orders to shipments. */
const JOIN_MS = 8;
/** Asking each service over its API: Orders for the order, Shipping for its delivery. */
const ORDERS_MS = 20;
const SHIPPING_MS = 30;

/**
 * Database per service. Orders and Shipping share one database; Shipping reads the orders table directly.
 * When Orders renames a column, every order placed until the fix, `ordersPerHour` for `fixMin` minutes, fails
 * to ship. Once each service owns its data, Shipping asks Orders' API or keeps its own copy, updated by events
 * `eventLagMs` later; a screen that needs both asks both services instead of one join. Modes: 0 shared,
 * 1 rename, 2 own data, 3 events, 4 queries across services, 5 recap (API calls and events together).
 */
export const dbPerServiceModel: Model = {
  defaults: { ordersPerHour: 1200, fixMin: 45, eventLagMs: 300, mode: 0 },
  run(i) {
    const ordersPerHour = clamp(fin(i.ordersPerHour, 1200), 1, 100_000);
    const fixMin = clamp(fin(i.fixMin, 45), 0, 1440);
    const eventLagMs = clamp(fin(i.eventLagMs, 300), 0, 60_000);
    const mode = clamp(Math.round(fin(i.mode, 0)), 0, 5);
    const broken = mode === 1;
    return {
      mode,
      schemaStage: mode === 5 ? 2 : mode,
      ordersPerHour,
      fixMin,
      eventLagMs,
      failedShipments: broken ? Math.round((ordersPerHour * fixMin) / 60) : 0,
      failPct: broken ? 100 : 0,
      joinMs: JOIN_MS,
      ordersMs: ORDERS_MS,
      shippingMs: SHIPPING_MS,
      composeMs: Math.max(ORDERS_MS, SHIPPING_MS),
      composeSerialMs: ORDERS_MS + SHIPPING_MS,
    };
  },
};
