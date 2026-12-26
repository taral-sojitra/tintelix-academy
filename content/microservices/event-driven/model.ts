import type { Model } from "@tintelix/schema";

const fin = (v: number | undefined, d: number) => (v !== undefined && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** OrderPlaced with only its ids: readers call Orders back for the rest. */
export const THIN_EVENT = JSON.stringify({ type: "OrderPlaced", eventId: "9f3c", orderId: 7001 });
/** OrderPlaced carrying what readers need, so nobody calls back. */
export const FAT_EVENT = JSON.stringify({ type: "OrderPlaced", eventId: "9f3c", orderId: 7001, customerId: 501, items: [{ sku: "TSH-RED-M", qty: 2 }], total: 2450, address: "12 MG Road, Pune" });
const bytes = (s: string) => new TextEncoder().encode(s).length;

/** Services Orders calls itself before the change: Payments, Stock, Email, Loyalty. */
const SYNC_KNOWS = 4;
/** Services that subscribe to OrderPlaced once Recommendations joins. */
const SUBSCRIBERS = 5;
/** Events in the chain: OrderPlaced, PaymentTaken, StockReserved. */
const CHAIN_EVENTS = 3;

/**
 * Event-driven architecture. Orders stops calling Payments, Stock, Email and Loyalty and publishes OrderPlaced;
 * each subscriber reacts, and a new one joins without a change to Orders. Services chain on each other's events.
 * A thin event makes each subscriber call Orders back, `ordersPerMin` times a minute each; a fat one carries the
 * data. Brokers deliver at least once, so `dupPct` of events arrive twice, and readers that remember event ids
 * skip the repeats. Modes: 0 calls, 1 one event, 2 a chain, 3 thin or fat, 4 duplicates, 5 idempotent readers.
 */
export const eventDrivenModel: Model = {
  defaults: { ordersPerMin: 40, dupPct: 1, mode: 0 },
  run(i) {
    const ordersPerMin = clamp(fin(i.ordersPerMin, 40), 1, 100_000);
    const dupPct = clamp(fin(i.dupPct, 1), 0, 100);
    const mode = clamp(Math.round(fin(i.mode, 0)), 0, 5);
    const ordersPerDay = Math.round(ordersPerMin * 1440);
    const dupPerDay = Math.round((ordersPerDay * dupPct) / 100);
    return {
      mode,
      eventStage: mode,
      ordersPerMin,
      dupPct,
      syncKnows: SYNC_KNOWS,
      eventKnows: 0,
      subscribers: SUBSCRIBERS,
      chainEvents: CHAIN_EVENTS,
      thinBytes: bytes(THIN_EVENT),
      fatBytes: bytes(FAT_EVENT),
      callbackRate: SUBSCRIBERS * ordersPerMin,
      ordersPerDay,
      dupPerDay,
      dupWeight: dupPct / 10,
      dupActed: mode === 5 ? 0 : dupPerDay,
    };
  },
};
