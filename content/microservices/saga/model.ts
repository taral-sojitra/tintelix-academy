import type { Model } from "@tintelix/schema";

const fin = (v: number | undefined, d: number) => (v !== undefined && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Steps in the order saga: ChargeCard, ReserveStock, BookCourier. */
const SAGA_STEPS = 3;
/** Steps with an undo: RefundCard and ReleaseStock (booking the courier is the step that fails). */
const UNDO_STEPS = 2;
/** Services that each know their part of the choreographed undo: Stock, Payments, Orders. */
const CHOREO_PARTS = 3;
/** Events to follow one failed order: OrderPlaced, PaymentTaken, StockReserved, ShippingFailed, StockReleased, PaymentRefunded. */
const SAGA_EVENTS = 6;
/** A failing refund is retried after 1, 2, 4, 8 and 16 minutes: 31 minutes of retrying in all. */
const RETRY_WINDOW_MIN = 1 + 2 + 4 + 8 + 16;

/**
 * The saga pattern. An order charges the card (Payments), reserves the items (Stock) and books a courier (Shipping),
 * each in its own database. `shipFailPct` of orders fail at Shipping: without a saga they stay charged and reserved;
 * with one, compensations release the stock and refund the card, run by an orchestrator or by events. When the
 * payment provider is down for `outageMin`, refunds are retried with backoff for 31 minutes, and the ones still
 * failing go to a person. Modes: 0 half done, 1 compensate, 2 orchestrator, 3 choreography, 4 a compensation fails.
 */
export const sagaModel: Model = {
  defaults: { ordersPerMin: 40, shipFailPct: 2, outageMin: 60, mode: 0 },
  run(i) {
    const ordersPerMin = clamp(fin(i.ordersPerMin, 40), 1, 100_000);
    const shipFailPct = clamp(fin(i.shipFailPct, 2), 0, 100);
    const outageMin = clamp(fin(i.outageMin, 60), 0, 1440);
    const mode = clamp(Math.round(fin(i.mode, 0)), 0, 4);
    const ordersPerDay = Math.round(ordersPerMin * 1440);
    const failedPerDay = Math.round((ordersPerDay * shipFailPct) / 100);
    const refundsPerMin = Math.round((failedPerDay / 1440) * 10) / 10;
    return {
      mode,
      sagaStage: mode,
      ordersPerMin,
      shipFailPct,
      outageMin,
      ordersPerDay,
      failedPerDay,
      halfDone: mode === 0 ? failedPerDay : 0,
      compensationsPerDay: failedPerDay * UNDO_STEPS,
      sagaSteps: SAGA_STEPS,
      undoSteps: UNDO_STEPS,
      choreoParts: CHOREO_PARTS,
      sagaEvents: SAGA_EVENTS,
      refundsPerMin,
      retryWindowSec: RETRY_WINDOW_MIN * 60,
      refundsHit: Math.round((failedPerDay / 1440) * outageMin),
      parkedRefunds: Math.round((failedPerDay / 1440) * Math.max(0, outageMin - RETRY_WINDOW_MIN)),
      storyFailPct: 100,
    };
  },
};
