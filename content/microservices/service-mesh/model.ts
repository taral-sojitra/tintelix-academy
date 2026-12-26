import type { Model } from "@tintelix/schema";

const fin = (v: number | undefined, d: number) => (v !== undefined && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const tenth = (v: number) => Math.round(v * 10) / 10;

/** The shop's services, the cross-cutting jobs each one writes itself, and the languages they're written in. */
const SERVICES = 12;
const CONCERNS = 4;
const LANGUAGES = 3;
/** Stock's pods, one of which goes bad. */
const STOCK_PODS = 3;
/** The proxy retries a failed call up to this many times (Istio's default retry policy). */
const RETRIES = 2;
/** Outlier detection: eject a pod after this many errors in a row, for this long (Envoy's defaults). */
const EJECT_AFTER = 5;
const EJECT_SEC = 30;
/** Workload certificates last this long (Istio's default) and are renewed before they expire. */
const CERT_TTL_SEC = 24 * 3600;
/** Calls a minute to Stock, and the share Stock v2's bug fails. */
const CALLS_PER_MIN = 6000;
const CANARY_ERR_PCT = 4;
/** One proxy's memory and delay; pods in the shop; services a typical request crosses. */
const SIDECAR_MB = 50;
const PODS = 60;
const PROXY_MS = 1;
const HOPS = 3;

/**
 * Service mesh. Twelve services each write retries, timeouts, TLS and metrics themselves; a sidecar proxy beside
 * each one does it instead, configured from one control plane. One of Stock's 3 pods fails `badFailPct` of its
 * calls: the proxy's two retries hide most of it, and outlier detection ejects the pod. Mutual TLS proves who's
 * calling; a weighted split sends `canaryPct` of calls to Stock v2. The cost: memory and latency per proxy.
 * Modes: 0 in the code, 1 sidecars, 2 retries, 3 mutual TLS, 4 canary, 5 cost.
 */
export const meshModel: Model = {
  defaults: { badFailPct: 60, canaryPct: 5, mode: 0 },
  run(i) {
    const badFailPct = clamp(fin(i.badFailPct, 60), 0, 100);
    const canaryPct = clamp(fin(i.canaryPct, 5), 0, 100);
    const mode = clamp(Math.round(fin(i.mode, 0)), 0, 5);
    const failOnce = badFailPct / STOCK_PODS;
    const failRetried = (failOnce / 100) ** (RETRIES + 1) * 100;
    const canaryCalls = Math.round((CALLS_PER_MIN * canaryPct) / 100);
    return {
      mode,
      meshStage: mode,
      badFailPct,
      canaryPct,
      services: SERVICES,
      concerns: CONCERNS,
      placesInCode: SERVICES * CONCERNS,
      languages: LANGUAGES,
      placesInMesh: 1,
      stockPods: STOCK_PODS,
      failOncePct: tenth(failOnce),
      failRetriedPct: tenth(failRetried),
      firstTryOkPct: 100 - tenth(failOnce),
      retriedOkPct: tenth(failOnce) - tenth(failRetried),
      extraCallsPct: Math.round(failOnce + failOnce ** 2 / 100),
      ejectAfter: EJECT_AFTER,
      ejectSec: EJECT_SEC,
      certTtlSec: CERT_TTL_SEC,
      callsPerMin: CALLS_PER_MIN,
      canaryCalls,
      canaryErrPct: CANARY_ERR_PCT,
      canaryErrors: Math.round((canaryCalls * CANARY_ERR_PCT) / 100),
      allErrors: Math.round((CALLS_PER_MIN * CANARY_ERR_PCT) / 100),
      stablePct: 100 - canaryPct,
      sidecarMb: SIDECAR_MB,
      pods: PODS,
      sidecarTotalMb: SIDECAR_MB * PODS,
      proxyMs: PROXY_MS,
      hopAddedMs: PROXY_MS * 2,
      hops: HOPS,
      requestAddedMs: PROXY_MS * 2 * HOPS,
    };
  },
};
