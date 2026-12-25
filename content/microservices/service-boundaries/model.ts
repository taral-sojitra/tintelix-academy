import type { Model } from "@tintelix/schema";

const fin = (v: number | undefined, d: number) => (v !== undefined && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Split by layer: Storefront, Business logic and Data access, so every change goes through all three. */
const LAYERS = 3;
/** Split by capability, a checkout in Orders asks Stock once for the whole cart and Payments once. */
const CAP_CALLS = 2;
/** "Product" in each context: Catalog 3 fields, Stock 2, Shipping 2, Payments 2 (the contexts widget lists them). */
const CONTEXT_FIELDS = [3, 2, 2, 2];

/**
 * Service boundaries. The shop's `changesPerWeek` feature changes, with the code split two ways. By layer, every
 * change touches all three layer services, so it needs three deploys and more than one team; a checkout of
 * `cartItems` items makes 1 + 2 a item + 2 network calls (storefront to logic, a price and a stock lookup an
 * item, the order and payment writes). By business capability, only `crossPct` of changes reach a second
 * service, and each crossing line adds chatter between services (`chatWeight`, for the board). Modes: 0 by layer, 1 by capability, 2 bounded contexts, 3 wrong lines.
 */
export const boundariesModel: Model = {
  defaults: { changesPerWeek: 20, crossPct: 10, cartItems: 3, mode: 0 },
  run(i) {
    const n = clamp(Math.round(fin(i.changesPerWeek, 20)), 1, 40);
    const crossPct = clamp(fin(i.crossPct, 10), 0, 100);
    const cartItems = clamp(Math.round(fin(i.cartItems, 3)), 1, 20);
    const mode = clamp(Math.round(fin(i.mode, 0)), 0, 3);
    const capCoordinated = Math.round((n * crossPct) / 100);
    const capDeploys = n + capCoordinated;
    return {
      mode,
      split: mode >= 1 ? 1 : 0,
      contextStage: mode >= 2 ? 1 : 0,
      changesPerWeek: n,
      crossPct,
      cartItems,
      layerServices: LAYERS,
      layerDeploys: LAYERS * n,
      layerCoordinated: n,
      layerCalls: 1 + 2 * cartItems + 2,
      layerDataCalls: 2 * cartItems + 2,
      capServices: capDeploys / n,
      capDeploys,
      capCoordinated,
      capCalls: CAP_CALLS,
      chatWeight: crossPct / 25,
      sharedFields: CONTEXT_FIELDS.reduce((a, b) => a + b, 0),
      contextFields: Math.max(...CONTEXT_FIELDS),
      contexts: CONTEXT_FIELDS.length,
    };
  },
};
