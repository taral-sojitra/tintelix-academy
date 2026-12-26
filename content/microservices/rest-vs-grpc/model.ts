import { encodeMessage, type ProtoField } from "@tintelix/api";
import type { Model } from "@tintelix/schema";

const fin = (v: number | undefined, d: number) => (v !== undefined && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The call: Orders asks Stock to reserve 2 of one T-shirt for order 7001. */
export const RESERVE_JSON = JSON.stringify({ orderId: 7001, sku: "TSH-RED-M", quantity: 2 });
/** The same request as a protobuf message: order_id = 1, sku = 2, quantity = 3. */
export const RESERVE_FIELDS: ProtoField[] = [
  { num: 1, type: "varint", value: 7001 },
  { num: 2, type: "string", value: "TSH-RED-M" },
  { num: 3, type: "varint", value: 2 },
];
const JSON_BYTES = new TextEncoder().encode(RESERVE_JSON).length;
const PROTO_BYTES = encodeMessage(RESERVE_FIELDS).length;

/** A reserve call usually takes this long. */
const CALL_MS = 40;
/** Calls one HTTP/2 connection carries at once (a common server limit). */
const STREAMS = 100;
/** The gateway's deadline for the whole request, Orders' own work, and REST's fixed timeout on each hop. */
const DEADLINE_MS = 300;
const ORDERS_WORK_MS = 50;
const REST_TIMEOUT_MS = 1000;
/** gRPC puts a 5-byte header (a compressed flag and a 4-byte length) before each message. */
const FRAME_BYTES = 5;
/** Stock runs this many instances behind the load balancer. */
const STOCK_INSTANCES = 3;

/** Connections handed out in turn to the instances: each instance's share of them, in %. */
function turnShares(connections: number): number[] {
  return Array.from({ length: STOCK_INSTANCES }, (_, i) => {
    const got = Math.floor(connections / STOCK_INSTANCES) + (i < connections % STOCK_INSTANCES ? 1 : 0);
    return (got / connections) * 100;
  });
}

/**
 * REST vs gRPC between services. Orders reserves stock `callRate` times a second. HTTP/1.1 carries one call at
 * a time per connection, so it keeps as many open as there are calls in flight; HTTP/2 carries them all as streams
 * on one. A layer 4 balancer hands out connections, not calls, so gRPC's single connection per Orders instance
 * (`ordersInstances` of them) lands on one Stock instance. A deadline passed down the chain lets a slow Stock
 * (`slowMs`) stop when nobody is waiting any more; with REST, Stock never hears that the callers gave up and
 * works until it's done. Modes: 0 REST over HTTP/1.1, 1 gRPC over HTTP/2, 2 deadlines,
 * 3 one connection, 4 balance each call.
 */
export const restGrpcModel: Model = {
  defaults: { callRate: 500, slowMs: 800, ordersInstances: 1, mode: 0 },
  run(i) {
    const callRate = clamp(fin(i.callRate, 500), 1, 100_000);
    const slowMs = clamp(fin(i.slowMs, 800), 1, 60_000);
    const ordersInstances = clamp(Math.round(fin(i.ordersInstances, 1)), 1, 50);
    const mode = clamp(Math.round(fin(i.mode, 0)), 0, 4);
    const inFlight = Math.max(1, Math.ceil((callRate * CALL_MS) / 1000));
    const h2Conns = Math.ceil(inFlight / STREAMS);
    const perCall = mode === 4;
    const shares = perCall ? Array(STOCK_INSTANCES).fill(100 / STOCK_INSTANCES) : turnShares(mode === 0 ? ordersInstances * inFlight : ordersInstances);
    const stockBudgetMs = DEADLINE_MS - ORDERS_WORK_MS;
    return {
      mode,
      wireStage: mode,
      perCall: perCall ? 1 : 0,
      callRate,
      ordersInstances,
      jsonBytes: JSON_BYTES,
      protoBytes: PROTO_BYTES,
      frameBytes: FRAME_BYTES,
      callMs: CALL_MS,
      inFlight,
      h1Conns: inFlight,
      h2Conns,
      deadlineMs: DEADLINE_MS,
      ordersWorkMs: ORDERS_WORK_MS,
      restTimeoutMs: REST_TIMEOUT_MS,
      slowMs,
      stockBudgetMs,
      restWastedMs: Math.max(0, slowMs - stockBudgetMs),
      grpcWastedMs: 0,
      deadlinePct: mode === 2 && slowMs > stockBudgetMs ? 100 : 0,
      share1Pct: shares[0]!,
      share2Pct: shares[1]!,
      share3Pct: shares[2]!,
      busiestPct: Math.max(...shares),
      idleInstances: shares.filter((s) => s === 0).length,
      stockInstances: STOCK_INSTANCES,
    };
  },
};
