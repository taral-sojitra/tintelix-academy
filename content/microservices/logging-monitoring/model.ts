import type { Model } from "@tintelix/schema";

const fin = (v: number | undefined, d: number) => (v !== undefined && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Services (gateway, Orders, Payments, Stock, Shipping) and pods each. */
const SERVICES = 5;
const PODS_EACH = 3;
/** Searching 15 log files by ssh and grep, against one search in a log store. */
const FIND_SEC = 45 * 60;
const CENTRAL_FIND_SEC = 5;
/** Lines one checkout leaves across the services. */
const REQUEST_LINES = 9;
const REQUESTS_PER_DAY = 2_000_000;
const LINE_BYTES = 300;
/** Payments' metrics on a normal minute. */
const RATE_PER_MIN = 1400;
const ERR_BASE_PCT = 0.3;
const P99_MS = 240;
const SCRAPE_SEC = 15;
/** Payments' error rate for each of the last 20 minutes (%): blips at minute 3 and minutes 9–11, an incident from 13. */
const ERRORS = [0.3, 0.3, 3.1, 0.3, 0.3, 0.3, 0.3, 0.3, 2.6, 2.8, 2.7, 0.3, 8, 8, 8, 8, 8, 8, 8, 8] as const;
const INCIDENT_FROM = 13;
const THRESHOLD_PCT = 2;

/**
 * Logging and monitoring. A failed checkout's story is spread over 15 log files on 15 pods; structured lines shipped to
 * one store, tagged with a request id, make it one search. Metrics count rate, errors and duration for everything.
 * An alert pages when Payments' errors have stayed above 2% for `forMin` whole minutes: short windows page on blips,
 * long ones page late. Modes: 0 scattered, 1 central, 2 request id, 3 metrics, 4 alerts.
 */
export const loggingModel: Model = {
  defaults: { linesPerRequest: 5, forMin: 5, mode: 0 },
  run(i) {
    const linesPerRequest = Math.round(clamp(fin(i.linesPerRequest, 5), 0, 1000));
    const forMin = Math.round(clamp(fin(i.forMin, 5), 1, 8));
    const mode = clamp(Math.round(fin(i.mode, 0)), 0, 4);
    const over = ERRORS.map((e) => e > THRESHOLD_PCT);
    const pages = over.map((_, m) => {
      const run = over.slice(Math.max(0, m - forMin + 1), m + 1);
      return run.length === forMin && run.every(Boolean) && !(m - forMin >= 0 && over[m - forMin]) ? 1 : 0;
    });
    const out: Record<string, number> = {
      mode,
      logStage: mode,
      linesPerRequest,
      forMin,
      services: SERVICES,
      podsEach: PODS_EACH,
      logFiles: SERVICES * PODS_EACH,
      otherFiles: SERVICES * PODS_EACH - 2,
      findSec: FIND_SEC,
      logStores: 1,
      centralFindSec: CENTRAL_FIND_SEC,
      requestLines: REQUEST_LINES,
      requestsPerDay: REQUESTS_PER_DAY,
      gbPerDay: (REQUESTS_PER_DAY * SERVICES * linesPerRequest * LINE_BYTES) / 1e9,
      ratePerMin: RATE_PER_MIN,
      errBasePct: ERR_BASE_PCT,
      p99Ms: P99_MS,
      scrapeSec: SCRAPE_SEC,
      thresholdPct: THRESHOLD_PCT,
      incidentFrom: INCIDENT_FROM,
      falsePages: pages.slice(0, INCIDENT_FROM - 1).filter(Boolean).length,
      detectSec: forMin * 60,
    };
    ERRORS.forEach((e, m) => {
      out[`err${m + 1}`] = e;
      out[`page${m + 1}`] = pages[m]!;
    });
    return out;
  },
};
