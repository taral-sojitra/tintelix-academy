import type { Model } from "@tintelix/schema";

const fin = (v: number | undefined, d: number) => (v !== undefined && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Spans in the checkout trace: gateway, orders, pricing, stock, payments, fraud-check, shipping-quote. */
const SPANS = 7;
/** Each span's own work, in ms: pricing, stock, payments (around the fraud check), the shipping quote. */
const PRICING_MS = 40;
const STOCK_MS = 70;
const PAY_MS = 30;
const SHIP_MS = 30;
/** Share of checkouts sent to the external fraud scorer: the slow ones. */
const SLOW_SHARE_PCT = 2;
const REQUESTS_PER_DAY = 2_000_000;
const SPAN_BYTES = 500;

type Span = [start: number, dur: number];

/** The checkout's spans, one after another (or pricing, stock and the quote at once), for a fraud check of `fraudMs`. */
function layout(fraudMs: number, parallel: boolean): Span[] {
  const pricing: Span = [20, PRICING_MS];
  const stock: Span = parallel ? [20, STOCK_MS] : [70, STOCK_MS];
  const payStart = parallel ? 100 : 150;
  const payments: Span = [payStart, fraudMs + PAY_MS];
  const fraud: Span = [payStart + 10, fraudMs];
  const payEnd = payStart + fraudMs + PAY_MS;
  const ship: Span = parallel ? [20, SHIP_MS] : [payEnd + 10, SHIP_MS];
  const ordersEnd = (parallel ? payEnd : payEnd + 10 + SHIP_MS) + 10;
  return [[0, ordersEnd + 10], [10, ordersEnd - 10], pricing, stock, payments, fraud, ship];
}

/**
 * Distributed tracing. A slow checkout (2% go to an external fraud scorer) is one trace of 7 spans: gateway, orders,
 * then pricing, stock, payments (with fraud-check inside) and a shipping quote. The waterfall names fraud-check as the
 * slow hop; calling pricing, stock and the quote at once saves 90 ms. Head sampling keeps `samplePct` of traces;
 * tail sampling keeps every slow one. Modes: 0 slow somewhere, 1 spans, 2 context, 3 parallel, 4 sampling, 5 connected.
 */
export const tracingModel: Model = {
  defaults: { fraudMs: 1590, samplePct: 1, mode: 0 },
  run(i) {
    const fraudMs = Math.round(clamp(fin(i.fraudMs, 1590), 0, 60_000));
    const samplePct = clamp(fin(i.samplePct, 1), 0, 100);
    const mode = clamp(Math.round(fin(i.mode, 0)), 0, 5);
    const seq = layout(fraudMs, false);
    const par = layout(fraudMs, true);
    const shown = mode === 3 ? par : seq;
    const slowPerDay = Math.round((REQUESTS_PER_DAY * SLOW_SHARE_PCT) / 100);
    const traceMb = (SPANS * SPAN_BYTES) / 1e6;
    const out: Record<string, number> = {
      mode,
      traceStage: mode,
      fraudMs,
      samplePct,
      spans: SPANS,
      totalMs: seq[0]![1],
      fastTotalMs: layout(0, false)[0]![1],
      parTotalMs: par[0]![1],
      savedMs: seq[0]![1] - par[0]![1],
      slowSpan: 6,
      slowSelfMs: fraudMs,
      otherMs: seq[0]![1] - fraudMs,
      payFastMs: PAY_MS,
      ordersP99Ms: seq[1]![1],
      paymentsP99Ms: seq[4]![1],
      slowSharePct: SLOW_SHARE_PCT,
      requestsPerDay: REQUESTS_PER_DAY,
      fullMb: Math.round(REQUESTS_PER_DAY * traceMb),
      headMb: Math.round((REQUESTS_PER_DAY * traceMb * samplePct) / 100),
      slowPerDay,
      headSlowKept: Math.round((slowPerDay * samplePct) / 100),
      tailSlowKept: slowPerDay,
      tailMb: Math.round(slowPerDay * traceMb + ((REQUESTS_PER_DAY - slowPerDay) * traceMb * samplePct) / 100),
    };
    shown.forEach(([start, dur], k) => {
      out[`s${k + 1}StartMs`] = start;
      out[`s${k + 1}DurMs`] = dur;
    });
    return out;
  },
};
