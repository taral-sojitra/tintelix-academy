import type { Model } from "@tintelix/schema";

const fin = (v: number | undefined, d: number) => (v !== undefined && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Each part of one checkout, in ms: Orders' own work, then the calls it makes. */
const ORDERS_MS = 20;
const PAYMENT_MS = 120;
const STOCK_MS = 40;
/** Handing an event to the broker. */
const PUBLISH_MS = 2;
/** The API gateway gives up on a checkout after this long. */
const TIMEOUT_MS = 2000;
/** Once it's back, Email works through waiting messages this fast (a minute). */
const EMAIL_RATE = 200;
/** Each service is up this share of the time (%). */
const SVC_AVAIL = 99.9;

/**
 * Sync vs async. A checkout calls Payments, Stock and Email one after another and waits for each, so it takes
 * the sum and needs all four services up; past the gateway's timeout, every checkout fails. Publishing an
 * "order placed" event instead lets Email work at its own pace: while Email is down for `downMin` minutes,
 * `ordersPerMin` orders a minute wait in the broker and drain once it's back. Modes: 0 the sync chain,
 * 1 a slow email, 2 publish an event, 3 Email down, 4 which calls must wait.
 */
export const syncAsyncModel: Model = {
  defaults: { emailMs: 300, downMin: 10, ordersPerMin: 40, mode: 0 },
  run(i) {
    const emailMs = clamp(fin(i.emailMs, 300), 10, 10_000);
    const downMin = clamp(fin(i.downMin, 10), 0, 1440);
    const ordersPerMin = clamp(fin(i.ordersPerMin, 40), 1, EMAIL_RATE - 20);
    const mode = clamp(Math.round(fin(i.mode, 0)), 0, 4);
    const sync = mode <= 1;
    const syncMs = ORDERS_MS + PAYMENT_MS + STOCK_MS + emailMs;
    const asyncMs = ORDERS_MS + PAYMENT_MS + STOCK_MS + PUBLISH_MS;
    const backlog = Math.round(ordersPerMin * downMin);
    return {
      mode,
      async: sync ? 0 : 1,
      ordersMs: ORDERS_MS,
      paymentMs: PAYMENT_MS,
      stockMs: STOCK_MS,
      emailMs,
      publishMs: PUBLISH_MS,
      timeoutMs: TIMEOUT_MS,
      syncMs,
      asyncMs,
      checkoutMs: sync ? syncMs : asyncMs,
      timeoutPct: sync && syncMs > TIMEOUT_MS ? 100 : 0,
      answerPct: sync && syncMs > TIMEOUT_MS ? 0 : 100,
      asyncLost: 0,
      waitServices: 2,
      laterServices: 3,
      syncServices: 4,
      asyncServices: 3,
      syncAvail: 100 * Math.pow(SVC_AVAIL / 100, 4),
      asyncAvail: 100 * Math.pow(SVC_AVAIL / 100, 3),
      downMin,
      ordersPerMin,
      backlog,
      syncFailed: backlog,
      catchUpMin: backlog / (EMAIL_RATE - ordersPerMin),
      emailDown: mode === 3 ? 1 : 0,
    };
  },
};
