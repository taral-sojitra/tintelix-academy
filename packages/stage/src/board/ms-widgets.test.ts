// @vitest-environment jsdom
import type { BoardWidget } from "@tintelix/schema";
import { paintWidget, widgetHtml } from "./widgets";
import { MS_CUSTOM } from "./ms-widgets";
import { NET_CUSTOM } from "./net-widgets";

function mount(w: BoardWidget, d: Record<string, number>, clock = 0): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = widgetHtml(w, "k");
  const root = host.querySelector<HTMLElement>('[data-w="k"]')!;
  paintWidget(root, w, d, clock);
  return root;
}

const changes: BoardWidget = { kind: "custom", name: "changes" };
/** The boundaries model's outputs for a week of changes (its own sums, as the model does them). */
const chg = (split: number, n: number, crossPct: number) => ({ split, changesPerWeek: n, crossPct, layerDeploys: 3 * n, capCoordinated: Math.round((n * crossPct) / 100), capDeploys: n + Math.round((n * crossPct) / 100) });
const cells = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-chg-grid i")].filter((c) => !c.hidden).map((c) => c.textContent);
const chgCap = (root: HTMLElement) => root.querySelector(".tx-ms-chg-cap")!.textContent;

describe("changes widget", () => {
  it("split by layer, every one of the week's 20 changes goes through all 3 layers", () => {
    const root = mount(changes, chg(0, 20, 10));
    expect(cells(root)).toEqual(Array(20).fill("3"));
    expect(chgCap(root)).toBe("20 changes, each through all 3 layers: 60 deploys");
  });

  it("split by capability, 2 of 20 changes cross two areas, spread through the week", () => {
    const root = mount(changes, chg(1, 20, 10));
    const shown = cells(root);
    expect(shown).toHaveLength(20);
    const twos = shown.flatMap((c, i) => (c === "2" ? [i] : []));
    expect(twos).toHaveLength(2);
    expect(twos[1]! - twos[0]!).toBeGreaterThan(1);
    expect(shown.filter((c) => c === "1")).toHaveLength(18);
    expect(chgCap(root)).toBe("2 of 20 changes cross two areas: 22 deploys");
  });

  it("counts the same crossing changes as the model at 50% and 80%", () => {
    expect(cells(mount(changes, chg(1, 20, 50))).filter((c) => c === "2")).toHaveLength(10);
    const root = mount(changes, chg(1, 20, 80));
    expect(cells(root).filter((c) => c === "2")).toHaveLength(16);
    expect(chgCap(root)).toBe("16 of 20 changes cross two areas: 36 deploys");
  });

  it("stays inside its grid for out-of-range inputs", () => {
    expect(cells(mount(changes, chg(1, 500, 300)))).toEqual(Array(40).fill("2"));
    expect(cells(mount(changes, chg(1, 0, -10)))).toEqual(["1"]);
  });
});

const contexts: BoardWidget = { kind: "custom", name: "contexts" };
const visibleCards = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>(".tx-ms-ctx-card")].filter((c) => !c.hidden && !c.closest("[hidden]")).map((c) => [c.querySelector("b")!.textContent, c.querySelector("p")!.textContent]);

describe("contexts widget", () => {
  it("shows one Product, edited by 4 teams, with all 9 fields", () => {
    const cards = visibleCards(mount(contexts, { contextStage: 0, contexts: 4 }));
    expect(cards).toHaveLength(1);
    expect(cards[0]![0]).toBe("Product · 4 teams");
    expect(cards[0]![1]!.split(" · ")).toHaveLength(9);
  });

  it("splits it into four contexts, each with only the fields it needs", () => {
    expect(visibleCards(mount(contexts, { contextStage: 1 }))).toEqual([
      ["Catalog", "name · photos · description"],
      ["Stock", "SKU · count"],
      ["Shipping", "weight · size"],
      ["Orders", "price · GST rate"],
    ]);
  });
});

describe("changes widget spread", () => {
  it("scatters the crossing changes instead of lining them up in a column", () => {
    const columns = (crossPct: number) =>
      new Set(cells(mount(changes, chg(1, 20, crossPct))).flatMap((c, i) => (c === "2" ? [i % 10] : [])));
    expect(columns(10).size).toBe(2);
    expect(columns(50).size).toBeGreaterThan(5);
  });
});

const schema: BoardWidget = { kind: "custom", name: "schema" };
const schOut = (schemaStage: number) => ({ schemaStage, fixMin: 45, failedShipments: schemaStage === 1 ? 900 : 0, eventLagMs: 300, ordersMs: 20, shippingMs: 30, composeMs: 30 });
const schHead = (root: HTMLElement) => root.querySelector(".tx-ms-sch-head")!.textContent;
const schRows = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-sch-row")].map((r) => [r.querySelector("em")!.textContent, r.querySelector("span")!.textContent, r.classList.contains("bad") ? "bad" : "ok"]);
const schCap = (root: HTMLElement) => root.querySelector(".tx-ms-sch-cap")!.textContent;

describe("schema widget", () => {
  it("shows both services using the shared orders table and its address column", () => {
    const root = mount(schema, schOut(0));
    expect(schHead(root)).toBe("orders (id, address, total) · shared");
    expect(schRows(root)).toEqual([
      ["Orders", "INSERT INTO orders (id, address, total) …", "ok"],
      ["Shipping", "SELECT address FROM orders WHERE id = 7001", "ok"],
    ]);
    expect(schCap(root)).toBe("Orders writes it, Shipping reads it: one table, two teams");
  });

  it("breaks Shipping's query when Orders renames the column", () => {
    const root = mount(schema, schOut(1));
    expect(schHead(root)).toBe("orders (id, delivery_address, total) · shared");
    expect(schRows(root)[1]).toEqual(["Shipping", 'ERROR: column "address" does not exist', "bad"]);
    expect(schCap(root)).toBe("900 orders can't ship until the fix (45 min)");
  });

  it("keeps Orders' API answer the same once the table is private", () => {
    const root = mount(schema, schOut(2));
    expect(schHead(root)).toBe("orders (id, delivery_address, total) · Orders only");
    expect(schRows(root).map((r) => r[1])).toEqual(["GET /orders/7001", '{ "id": 7001, "address": "12 MG Road, Pune" }']);
    expect(schCap(root)).toBe("the table changed; the API's answer didn't");
  });

  it("updates Shipping's own copy from an AddressChanged event, a little later", () => {
    const root = mount(schema, schOut(3));
    expect(schRows(root).map((r) => r[1])).toEqual(['publishes AddressChanged { "orderId": 7001, … }', "updates its copy 300 ms later"]);
    expect(schCap(root)).toBe("for 300 ms the two copies differ");
  });

  it("answers the support screen by asking both services at once", () => {
    const root = mount(schema, schOut(4));
    expect(schRows(root).map((r) => r[1])).toEqual(["GET /orders/7001 · 20 ms", "GET /shipments?order=7001 · 30 ms"]);
    expect(schCap(root)).toBe("20 ms and 30 ms at once: 30 ms");
  });
});

const chain: BoardWidget = { kind: "custom", name: "chain" };
const chOut = (emailMs: number, async = 0) => ({ ordersMs: 20, paymentMs: 120, stockMs: 40, emailMs, publishMs: 2, timeoutMs: 2000, checkoutMs: async ? 182 : 180 + emailMs, timeoutPct: !async && 180 + emailMs > 2000 ? 100 : 0, async });
const segs = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-chn-key span")].map((s) => s.textContent);
const segWidth = (root: HTMLElement, i: number) => parseFloat(root.querySelectorAll<HTMLElement>(".tx-ms-chn-track span")[i]!.style.width);
const limit = (root: HTMLElement) => root.querySelector<HTMLElement>(".tx-ms-chn-limit")!;
const chCap = (root: HTMLElement) => root.querySelector(".tx-ms-chn-cap")!.textContent;

describe("chain widget", () => {
  it("lays out one checkout as four waits, under the gateway's limit", () => {
    const root = mount(chain, chOut(300));
    expect(segs(root)).toEqual(["Orders 20 ms", "Payments 120 ms", "Stock 40 ms", "Email 300 ms"]);
    expect(chCap(root)).toBe("480 ms for one checkout");
    expect(limit(root).hidden).toBe(false);
  });

  it("runs past the limit when Email slows to 2.5 seconds", () => {
    const root = mount(chain, chOut(2500));
    expect(chCap(root)).toBe("2680 ms needed; the gateway gives up at 2000 ms");
    expect(segWidth(root, 3)).toBeGreaterThan(segWidth(root, 1));
    expect([0, 1, 2, 3].reduce((a, i) => a + segWidth(root, i), 0)).toBeLessThanOrEqual(100.01);
  });

  it("ends with a 2 ms publish once email reads an event", () => {
    const root = mount(chain, chOut(5000, 1));
    expect(segs(root)[3]).toBe("publish 2 ms");
    expect(limit(root).hidden).toBe(true);
    expect(chCap(root)).toBe("182 ms for one checkout; email reads it later");
  });
});

const wire: BoardWidget = { kind: "custom", name: "wire" };
const wOut = (wireStage: number, extra: Record<string, number> = {}) => ({ wireStage, jsonBytes: 47, protoBytes: 16, frameBytes: 5, stockInstances: 3, deadlineMs: 300, stockBudgetMs: 250, restWastedMs: 550, share1Pct: 100, share2Pct: 0, share3Pct: 0, idleInstances: 2, busiestPct: 100, ...extra });
const wRows = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-wire-row")].map((r) => [r.querySelector("em")!.textContent, r.querySelector("span")!.textContent]);
const wCap = (root: HTMLElement) => root.querySelector(".tx-ms-wire-cap")!.textContent;

describe("wire widget", () => {
  it("shows the REST call as text: request line, header, JSON body", () => {
    const root = mount(wire, wOut(0));
    expect(wRows(root)).toEqual([
      ["request", "POST /stock/reservations HTTP/1.1"],
      ["header", "Content-Type: application/json"],
      ["body", '{"orderId":7001,"sku":"TSH-RED-M","quantity":2}'],
    ]);
    expect(wCap(root)).toBe("47 bytes of JSON; headers sent as text with every call");
  });

  it("shows the gRPC call as its framed protobuf bytes", () => {
    const root = mount(wire, wOut(1));
    expect(wRows(root)).toEqual([
      ["request", ":path /stock.v1.Stock/Reserve"],
      ["header", "content-type: application/grpc"],
      ["body", "00 00 00 00 10 08 d9 36 12 09 54 53 48 2d 52 45 44 2d 4d 18 02"],
    ]);
    expect(wCap(root)).toBe("16 bytes, plus 5 bytes of framing; repeated headers shrink to a few bytes");
  });

  it("passes the deadline down the chain as grpc-timeout", () => {
    const root = mount(wire, wOut(2));
    expect(wRows(root).map((r) => r[1])).toEqual(["to Orders · grpc-timeout: 300m", "to Stock · grpc-timeout: 250m", "stops at 250 ms if not done"]);
    expect(wCap(root)).toBe("with REST, Stock would work on for 550 ms after the gateway gave up");
  });

  it("shows each Stock instance's share of calls", () => {
    const root = mount(wire, wOut(3));
    expect(wRows(root)).toEqual([["Stock 1", "100% of calls"], ["Stock 2", "0% of calls"], ["Stock 3", "0% of calls"]]);
    expect(wCap(root)).toBe("one connection per Orders instance: 2 of 3 instances idle");
    const even = mount(wire, wOut(4, { share1Pct: 100 / 3, share2Pct: 100 / 3, share3Pct: 100 / 3, idleInstances: 0, busiestPct: 100 / 3 }));
    expect(wRows(even).map((r) => r[1])).toEqual(["33% of calls", "33% of calls", "33% of calls"]);
    expect(wCap(even)).toBe("each call balanced on its own: 33% each");
  });
});

const addresses: BoardWidget = { kind: "custom", name: "addresses" };
const aOut = (registryStage: number) => ({ registryStage, ttlSec: 15, cacheSec: 30 });
const aRows = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-adr-row")].filter((r) => !r.hidden).map((r) => [r.querySelector("em")!.textContent, r.querySelector("span")!.textContent, r.classList.contains("bad") ? "bad" : "ok"]);
const aCap = (root: HTMLElement) => root.querySelector(".tx-ms-adr-cap")!.textContent;

describe("addresses widget", () => {
  it("shows the config file still listing the old addresses", () => {
    const root = mount(addresses, aOut(0));
    expect(aRows(root)).toEqual([
      ["config", "payments = 10.0.2.15:8080, 10.0.2.16:8080, 10.0.2.17:8080", "bad"],
      ["running", "10.0.2.31:8080, 10.0.2.32:8080, 10.0.2.33:8080", "ok"],
    ]);
    expect(aCap(root)).toBe("the file still lists the old addresses");
  });

  it("lists the instances that registered themselves", () => {
    const root = mount(addresses, aOut(1));
    expect(aRows(root)).toEqual([
      ["Payments 1", "10.0.2.31:8080 · healthy", "ok"],
      ["Payments 2", "10.0.2.32:8080 · healthy", "ok"],
      ["Payments 3", "10.0.2.33:8080 · healthy", "ok"],
    ]);
    expect(aCap(root)).toBe("Orders caches this list for 30 s");
  });

  it("keeps a crashed instance until its heartbeats are missed", () => {
    const root = mount(addresses, aOut(2));
    expect(aRows(root)[2]).toEqual(["Payments 3", "10.0.2.33:8080 · crashed, no heartbeat", "bad"]);
    expect(aCap(root)).toBe("dropped after 15 s; Orders' copy can be 30 s older");
  });

  it("gives Orders one stable name when the platform does the looking up", () => {
    const root = mount(addresses, aOut(4));
    expect(aRows(root).map((r) => r[1])).toEqual(["payments.shop.svc.cluster.local", "10.96.0.20, one stable address", "each new connection to a healthy instance"]);
  });
});

const log: BoardWidget = { kind: "custom", name: "log" };
const lOut = (logStage: number, extra: Record<string, number> = {}) => ({ logStage, rabbitStored: 0, storedMsgs: 403_200, retentionDays: 7, headOffset: 5_183_999, oldestOffset: 4_780_800, loyaltyOffset: 5_183_879, loyaltyLag: 120, replaySec: 4838.4, readRate: 5000, partitions: 6, consumers: 3, activeConsumers: 3, idleConsumers: 0, ...extra });
const lRows = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-log-row")].filter((r) => !r.hidden && !r.closest("[hidden]")).map((r) => `${r.querySelector("em")!.textContent} · ${r.querySelector("span")!.textContent}`);
const lLanes = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-log-lanes i")].filter((c) => !c.hidden && !c.closest("[hidden]")).map((c) => c.textContent);
const lIdle = (root: HTMLElement) => root.querySelector<HTMLElement>(".tx-ms-log-idle")!;
const lCap = (root: HTMLElement) => root.querySelector(".tx-ms-log-cap")!.textContent;

describe("log widget", () => {
  it("shows RabbitMQ routing a copy into each reader's queue and deleting it on ack", () => {
    const root = mount(log, lOut(0));
    expect(lRows(root)).toEqual(["exchange · orders · key order.placed", "queue email · waiting 0 · deleted on ack", "queue loyalty · waiting 0 · deleted on ack"]);
    expect(lCap(root)).toBe("a message lives until its reader acknowledges it");
  });

  it("gives a new reader an empty queue", () => {
    const root = mount(log, lOut(1));
    expect(lRows(root)[2]).toBe("queue analytics · new · starts empty");
    expect(lCap(root)).toBe("every earlier order was deleted on ack");
  });

  it("shows Kafka's log with each reader at its own offset", () => {
    const root = mount(log, lOut(2));
    expect(lRows(root)).toEqual(["topic orders · 403,200 messages, 7-day retention", "Email · offset 5,183,999 · up to date", "Loyalty · offset 5,183,879 · 120 behind"]);
    expect(lRows(mount(log, lOut(2, { retentionDays: 1, storedMsgs: 57_600 })))[0]).toBe("topic orders · 57,600 messages, 1-day retention");
    expect(lCap(root)).toBe("reading doesn't delete: each reader keeps its own offset");
  });

  it("replays from the oldest kept offset for a new reader, at Analytics' own pace", () => {
    const root = mount(log, lOut(3));
    expect(lRows(root)[1]).toBe("Analytics · offset 4,780,800 → 5,183,999 · replaying");
    expect(lCap(root)).toBe("403,200 messages in about 81 min at Analytics' 5,000 a minute");
  });

  it("assigns partitions to consumers, never more lanes than partitions", () => {
    const root = mount(log, lOut(4));
    expect(lRows(root)).toEqual([]);
    expect(lLanes(root)).toEqual(["p0 · c1", "p1 · c2", "p2 · c3", "p3 · c1", "p4 · c2", "p5 · c3"]);
    expect(lIdle(root).hidden).toBe(true);
    expect(lCap(root)).toBe("consumers busy: 3 of 3; order kept within each partition");
    const crowded = mount(log, lOut(4, { consumers: 12, activeConsumers: 6, idleConsumers: 6 }));
    expect(lLanes(crowded)).toEqual(["p0 · c1", "p1 · c2", "p2 · c3", "p3 · c4", "p4 · c5", "p5 · c6"]);
    expect(lIdle(crowded).hidden).toBe(false);
    expect(lIdle(crowded).textContent).toBe("c7–c12 idle");
    expect(lCap(crowded)).toBe("consumers busy: 6 of 12; order kept within each partition");
    const one = mount(log, lOut(4, { partitions: 1, consumers: 2, activeConsumers: 1, idleConsumers: 1 }));
    expect(lLanes(one)).toEqual(["p0 · c1"]);
    expect(lIdle(one).textContent).toBe("c2 idle");
  });
});

const events: BoardWidget = { kind: "custom", name: "events" };
const eOut = (eventStage: number) => ({ eventStage, syncKnows: 4, eventKnows: 0, thinBytes: 54, fatBytes: 151, callbackRate: 200, dupPerDay: 576, dupPct: 1, dupActed: eventStage === 5 ? 0 : 576 });
const eRows = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-evt-row")].filter((r) => !r.hidden).map((r) => `${r.querySelector("em")!.textContent} · ${r.querySelector("span")!.textContent}`);
const eCap = (root: HTMLElement) => root.querySelector(".tx-ms-evt-cap")!.textContent;

describe("events widget", () => {
  it("shows Orders calling each service itself", () => {
    const root = mount(events, eOut(0));
    expect(eRows(root)).toEqual(["Orders calls · Payments, Stock, Email, Loyalty", "a new reader · change Orders, test, redeploy"]);
    expect(eCap(root)).toBe("Orders knows 4 services");
  });

  it("shows one event and its subscribers, Recommendations among them", () => {
    const root = mount(events, eOut(1));
    expect(eRows(root)).toEqual(["published · OrderPlaced", "subscribers · Payments, Stock, Email, Loyalty, Recommendations"]);
    expect(eCap(root)).toBe("Orders knows 0 of them; Recommendations joined without a change to Orders");
  });

  it("lists the chain of events in order", () => {
    expect(eRows(mount(events, eOut(2)))).toEqual(["1 · OrderPlaced → Payments", "2 · PaymentTaken → Stock", "3 · StockReserved → Email"]);
  });

  it("compares a thin event with a fat one", () => {
    const root = mount(events, eOut(3));
    expect(eRows(root)).toEqual(["thin · type, eventId, orderId", "fat · type, eventId, orderId, customerId, items, total, address"]);
    expect(eCap(root)).toBe("thin: 54 bytes, then 200 calls back to Orders a minute; fat: 151 bytes, no calls back");
  });

  it("shows a duplicate delivery acted on twice, then skipped", () => {
    const twice = mount(events, eOut(4));
    expect(eRows(twice)).toEqual(["event 9f3c · OrderPlaced 7001, delivered twice", "Email · sent the receipt twice"]);
    expect(eCap(twice)).toBe("576 duplicates a day at 1% redelivery");
    const once = mount(events, eOut(5));
    expect(eRows(once)[1]).toBe("Email · seen 9f3c already · skipped");
    expect(eCap(once)).toBe("duplicates acted on: 0");
  });
});

const saga: BoardWidget = { kind: "custom", name: "saga" };
const sOut = (sagaStage: number, extra: Record<string, number> = {}) => ({ sagaStage, halfDone: sagaStage === 0 ? 1152 : 0, compensationsPerDay: 2304, choreoParts: 3, refundsHit: 48, parkedRefunds: 23, ...extra });
const sRows = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-saga-row")].filter((r) => !r.hidden).map((r) => `${r.querySelector("em")!.textContent} · ${r.querySelector("span")!.textContent}`);
const sTones = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-saga-row")].filter((r) => !r.hidden).map((r) => r.dataset.tone);
const sCap = (root: HTMLElement) => root.querySelector(".tx-ms-saga-cap")!.textContent;

describe("saga widget", () => {
  it("shows two steps done and the third failed, with the half-done count", () => {
    const root = mount(saga, sOut(0));
    expect(sRows(root)).toEqual(["1 · ChargeCard · Payments: done", "2 · ReserveStock · Stock: done", "3 · BookCourier · Shipping: failed"]);
    expect(sTones(root)).toEqual(["done", "done", "failed"]);
    expect(sCap(root)).toBe("1,152 orders a day charged and reserved, never shipped");
  });

  it("undoes the done steps backwards", () => {
    const root = mount(saga, sOut(1));
    expect(sRows(root)).toEqual(["3 · BookCourier · Shipping: failed", "2 · ReleaseStock · Stock: undone", "1 · RefundCard · Payments: undone"]);
    expect(sTones(root)).toEqual(["failed", "undone", "undone"]);
    expect(sCap(root)).toBe("order cancelled, not half done; 2,304 compensations a day");
  });

  it("shows the orchestrator's saga row, then the events that undo it", () => {
    expect(sRows(mount(saga, sOut(2)))).toEqual(["saga 7001 · step 3, BookCourier: failed", "now · ReleaseStock, then RefundCard", "kept in · the orchestrator's own table"]);
    const choreo = mount(saga, sOut(3));
    expect(sRows(choreo)).toEqual(["ShippingFailed · Stock releases the items", "StockReleased · Payments refunds the card", "PaymentRefunded · Orders cancels the order"]);
    expect(sCap(choreo)).toBe("no one runs the undo: 3 services each know their part");
  });

  it("shows a failing refund retried with backoff, and what's left for a person", () => {
    const root = mount(saga, sOut(4));
    expect(sRows(root)).toEqual(["RefundCard 7001 · provider down, retry in 1 min", "backoff · 1, 2, 4, 8, 16 min, key saga-7001"]);
    expect(sTones(root)).toEqual(["failed", "undone"]);
    expect(sCap(root)).toBe("refunds hit: 48; left for a person: 23");
  });
});

const cqrs: BoardWidget = { kind: "custom", name: "cqrs" };
const qOut = (cqrsStage: number, extra: Record<string, number> = {}) => ({ cqrsStage, joinTables: 4, joinMs: 40, readMs: 2, viewsPerMin: 6000, joinSec: 240, readSec: 12, readModels: 2, lagMs: 500, exampleReadMs: 250, missingPct: 25, missingFixedPct: 0, ...extra });
const qRows = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-cq-row")].filter((r) => !r.hidden).map((r) => `${r.querySelector("em")!.textContent} · ${r.querySelector("span")!.textContent}`);
const qCap = (root: HTMLElement) => root.querySelector(".tx-ms-cq-cap")!.textContent;

describe("cqrs widget", () => {
  it("shows the join every view runs, and what it costs the database", () => {
    const root = mount(cqrs, qOut(0));
    expect(qRows(root)).toEqual(["query · JOIN orders, order_items, products, customers", "each view · 40 ms, 6,000 views a minute"]);
    expect(qCap(root)).toBe("4 min of database work a minute, on the database that takes the writes");
  });

  it("splits commands from queries", () => {
    const root = mount(cqrs, qOut(1));
    expect(qRows(root)).toEqual(["command · PlaceOrder → write model, 4 tables", "query · my-orders/501 → rows for 501, no join, 2 ms"]);
    expect(qCap(root)).toBe("12 s of read work a minute, down from 4 min");
  });

  it("projects one event into each read model", () => {
    const root = mount(cqrs, qOut(2));
    expect(qRows(root)).toEqual(["OrderPlaced 7001 · My orders: a row for customer 501", "OrderPlaced 7001 · Ops dashboard: one more in the 18:00 hour"]);
    expect(qCap(root)).toBe("2 read models, each kept up to date by its own projector");
  });

  it("puts the read before the projection when the read model lags, then shows the write's answer", () => {
    const lag = mount(cqrs, qOut(3));
    expect(qRows(lag)).toEqual(["write · order 7001 saved", "+250 ms · My orders read: no 7001 yet", "+500 ms · projector adds 7001"]);
    expect(qCap(lag)).toBe("25% of shoppers look before it lands");
    const fixed = mount(cqrs, qOut(4));
    expect(qRows(fixed)).toEqual(["PlaceOrder · answers with order 7001 as saved", "page · shows 7001 now; My orders catches up in 500 ms"]);
    expect(qCap(fixed)).toBe("shoppers who miss their own order: 0%");
  });
});

const account: BoardWidget = { kind: "custom", name: "account" };
const gOut = (accountStage: number, extra: Record<string, number> = {}) => ({ accountStage, hasSnapshot: 1, amt1: 5000, amt2: 1200, amt3: 800, amt4: 2150, bal1: 5000, bal2: 3800, bal3: 4600, bal4: 2450, balance: 2450, eventCount: 20_000, loadMs: 400, snapshotEvery: 1000, snapTail: 1000, snapLoadMs: 20, snapshots: 20, rightAmt: 80, correction: 720, corrected: 1730, ...extra });
const gRows = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-acct-row")].filter((r) => !r.hidden).map((r) => `${r.querySelector("em")!.textContent} · ${r.querySelector("span")!.textContent}`);
const gCap = (root: HTMLElement) => root.querySelector(".tx-ms-acct-cap")!.textContent;

describe("account widget", () => {
  it("shows only the stored total, overwritten by each update", () => {
    const root = mount(account, gOut(0));
    expect(gRows(root)).toEqual(["accounts · id 501, balance ₹2,450", "last change · UPDATE accounts SET balance = 2450"]);
    expect(gCap(root)).toBe("how it got to ₹2,450: not recorded");
  });

  it("lists the events with a running balance", () => {
    const root = mount(account, gOut(1));
    expect(gRows(root)).toEqual(["MoneyDeposited · +₹5,000 → ₹5,000", "MoneyWithdrawn · −₹1,200 → ₹3,800", "MoneyDeposited · +₹800 → ₹4,600", "MoneyWithdrawn · −₹2,150 → ₹2,450"]);
    expect(gCap(root)).toBe("after AccountOpened: ₹2,450, worked out from the events in order");
  });

  it("shows what a load replays, with and without snapshots", () => {
    const replay = mount(account, gOut(2));
    expect(gRows(replay)).toEqual(["events · 20,000 on this account", "each load · applies all 20,000: 400 ms"]);
    expect(gCap(replay)).toBe("every deposit adds one more to replay");
    const snap = mount(account, gOut(3));
    expect(gRows(snap)).toEqual(["snapshot · every 1,000 events, 20 stored", "each load · at most 1,000 events after it: 20 ms"]);
    expect(gCap(snap)).toBe("was 400 ms replaying all 20,000");
    const none = mount(account, gOut(3, { eventCount: 1000, loadMs: 20, snapshotEvery: 5000, snapTail: 1000, snapLoadMs: 20, snapshots: 0, hasSnapshot: 0 }));
    expect(gRows(none)).toEqual(["snapshot · every 5,000 events, none yet", "each load · no snapshot yet: replays all 1,000, 20 ms"]);
    expect(gCap(none)).toBe("the account hasn't reached its first snapshot");
  });

  it("answers new questions from the same events, and fixes a mistake with a new one", () => {
    expect(gRows(mount(account, gOut(4)))).toEqual(["statement · each event, with its running balance", "spending report · withdrawals summed by month", "before the ₹2,150 withdrawal · replay the events before it: ₹4,600"]);
    const fix = mount(account, gOut(5));
    expect(gRows(fix)).toEqual(["MoneyDeposited · +₹800 → ₹4,600", "MoneyWithdrawn · −₹2,150 → ₹2,450", "DepositCorrected · −₹720 → ₹1,730"]);
    expect(gCap(fix)).toBe("the ₹800 should have been ₹80: fixed by a new event, not an edit");
  });
});

describe("Microservices widget names", () => {
  it("never reuse a name the main widget registry already defines", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const src = readFileSync(join(__dirname, "widgets.ts"), "utf8");
    const own = [...src.matchAll(/^ {2}([a-zA-Z]\w*): \{/gm)].map((m) => m[1]!);
    expect(own.length).toBeGreaterThan(10);
    expect(own).toContain("ledger");
    expect(Object.keys(MS_CUSTOM).filter((k) => own.includes(k))).toEqual([]);
    expect(Object.keys(MS_CUSTOM).filter((k) => k in NET_CUSTOM)).toEqual([]);
  });
});

const image: BoardWidget = { kind: "custom", name: "image" };
const iOut = (dockerStage: number, extra: Record<string, number> = {}) => ({ dockerStage, envDiffs: 3, imageMb: 368, baseMb: 75, runtimeMb: 110, pkgMb: 1, depsMb: 180, appMb: 2, badRebuildSec: 92, goodRebuildSec: 2, badPushMb: 183, goodPushMb: 2, buildsPerDay: 40, badDailySec: 3680, goodDailySec: 80, badDailyMb: 7320, goodDailyMb: 80, innerPid: 1, hostPid: 23_514, containerStartSec: 1, vmBootSec: 45, memLimitMb: 512, peakMb: 420, overLimit: 0, exitCode: 137, perHost: 28, hostGb: 16, ...extra });
const iRows = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-img-row")].filter((r) => !r.hidden).map((r) => `${r.querySelector("em")!.textContent} · ${r.querySelector("span")!.textContent}`);
const iCap = (root: HTMLElement) => root.querySelector(".tx-ms-img-cap")!.textContent;

describe("image widget", () => {
  it("lists what differs between the laptop and the server", () => {
    const root = mount(image, iOut(0));
    expect(iRows(root)).toEqual(["laptop · Node 22.11, libvips 8.15, OpenSSL 3.0", "server · Node 18.20, libvips 8.10, OpenSSL 1.1"]);
    expect(iCap(root)).toBe("3 differences, and Orders crashes on the first photo");
  });

  it("stacks the image's layers, top first", () => {
    const root = mount(image, iOut(1));
    expect(iRows(root)).toEqual(["COPY . . · 2 MB", "RUN npm ci · 180 MB", "COPY package*.json · 1 MB", "Node 22.11 · 110 MB", "debian:bookworm-slim · 75 MB"]);
    expect(iCap(root)).toBe("orders:1.4, 368 MB: the same bytes on the laptop and the server");
  });

  it("compares the two Dockerfile orders", () => {
    const root = mount(image, iOut(2));
    expect(iRows(root)).toEqual(["COPY . . before npm ci · a code change: 92 s, 183 MB pushed", "npm ci before COPY . . · a code change: 2 s, 2 MB pushed"]);
    expect(iCap(root)).toBe("40 builds a day: 61 min and 7,320 MB, or 80 s and 80 MB");
  });

  it("shows the container as a process with its own view", () => {
    const root = mount(image, iOut(3));
    expect(iRows(root)).toEqual(["inside · PID 1: node server.js", "on the host · PID 23514, a normal process", "its own · files from the image, network, process list"]);
    expect(iCap(root)).toBe("starts in 1 s; a virtual machine boots in 45 s");
  });

  it("shows the limit fitting, or the kill when it's under the peak", () => {
    const fits = mount(image, iOut(4));
    expect(iRows(fits)).toEqual(["limit · 512 MB of memory (a cgroup)", "Orders peaks at · 420 MB: fits"]);
    expect(iCap(fits)).toBe("if every limit must fit in memory, 28 like it fit on a 16 GB host");
    const over = mount(image, iOut(4, { memLimitMb: 384, overLimit: 1 }));
    expect(iRows(over)).toEqual(["limit · 384 MB of memory (a cgroup)", "Orders peaks at · 420 MB: over the limit"]);
    expect(iCap(over)).toBe("killed with exit code 137 (128 + 9, KILL), then restarted if its restart policy says so");
  });
});

const cluster: BoardWidget = { kind: "custom", name: "cluster" };
const kOut = (k8sStage: number, extra: Record<string, number> = {}) => ({ k8sStage, manualFixSec: 2400, replicas: 3, podReplaceSec: 5, notReadySec: 50, evictSec: 300, nodeReplaceSec: 350, lostPods: 1, leftPods: 2, capacityLeftPct: 67, outageSec: 0, unavailableAllowed: 0, minReady: 3, rolloutSec: 60, graceSec: 30, ...extra });
const kRows = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-k8s-row")].filter((r) => !r.hidden).map((r) => `${r.querySelector("em")!.textContent} · ${r.querySelector("span")!.textContent}`);
const kCap = (root: HTMLElement) => root.querySelector(".tx-ms-k8s-cap")!.textContent;

describe("cluster widget", () => {
  it("shows containers run by hand, one server down", () => {
    const root = mount(cluster, kOut(0));
    expect(kRows(root)).toEqual(["node-1 · orders, started with docker run", "node-2 · orders, started with docker run", "node-3 · down since 03:00; nothing moves its container"]);
    expect(kCap(root)).toBe("a person fixes it in about 40 min");
  });

  it("shows desired state against what's running", () => {
    expect(kRows(mount(cluster, kOut(1)))).toEqual(["desired · replicas: 3 (a Deployment)", "running · 3", "control loop · compares the two and fixes any difference"]);
  });

  it("shows a node failing, with capacity left or an outage", () => {
    const root = mount(cluster, kOut(2));
    expect(kRows(root)).toEqual(["node-3 · NotReady after 50 s without a heartbeat", "its pods · moved after 5 min more, by default", "pods left meanwhile · 2 of 3"]);
    expect(kCap(root)).toBe("capacity left: 67%");
    const one = mount(cluster, kOut(2, { replicas: 1, lostPods: 1, leftPods: 0, capacityLeftPct: 0, outageSec: 350 }));
    expect(kRows(one)[2]).toBe("pods left meanwhile · 0 of 1");
    expect(kCap(one)).toBe("no pods left: Orders is down for 6 min");
  });

  it("shows the Service and the rolling update", () => {
    const svc = mount(cluster, kOut(3));
    expect(kRows(svc)).toEqual(["Service · orders.shop.svc, one stable name", "ready pods · 3, each with its own IP", "a replaced pod · gets a new IP; the Service follows it"]);
    expect(kCap(mount(cluster, kOut(4, { minReady: 0, replicas: 1, unavailableAllowed: 1 })))).toBe("the rollout takes about 60 s, with a gap: no pod ready for a moment");
    expect(kCap(svc)).toBe("a pod gets calls only once its readiness probe passes");
    const roll = mount(cluster, kOut(4));
    expect(kRows(roll)).toEqual(["update · orders:1.4 → 1.5, one extra pod at a time", "old pod · SIGTERM, 30 s to finish, then SIGKILL", "ready pods · never below 3 (of 3)"]);
    expect(kCap(roll)).toBe("the rollout takes about 60 s");
  });
});

const mesh: BoardWidget = { kind: "custom", name: "mesh" };
const mOut = (meshStage: number, extra: Record<string, number> = {}) => ({ meshStage, services: 12, concerns: 4, placesInCode: 48, languages: 3, placesInMesh: 1, stockPods: 3, badFailPct: 60, failOncePct: 20, failRetriedPct: 0.8, extraCallsPct: 24, ejectAfter: 5, ejectSec: 30, certTtlSec: 86_400, canaryPct: 5, stablePct: 95, canaryCalls: 300, canaryErrors: 12, allErrors: 240, sidecarMb: 50, pods: 60, sidecarTotalMb: 3000, proxyMs: 1, hopAddedMs: 2, requestAddedMs: 6, ...extra });
const mRows = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-mesh-row")].filter((r) => !r.hidden).map((r) => `${r.querySelector("em")!.textContent} · ${r.querySelector("span")!.textContent}`);
const mCap = (root: HTMLElement) => root.querySelector(".tx-ms-mesh-cap")!.textContent;

describe("mesh widget", () => {
  it("shows the same plumbing written three times, then once", () => {
    const code = mount(mesh, mOut(0));
    expect(mRows(code)).toEqual(["Orders (Node.js) · its own retries, timeouts, TLS, metrics", "Payments (Java) · the same four, another library", "Stock (Go) · the same four, a third library"]);
    expect(mCap(code)).toBe("48 copies of the same plumbing, in 3 languages");
    const side = mount(mesh, mOut(1));
    expect(mRows(side)).toEqual(["Orders → Payments · redirected to Orders' own proxy", "proxy → proxy · retries, timeouts, TLS, metrics", "control plane · one config, pushed to every proxy"]);
    expect(mCap(side)).toBe("places to configure it: 1");
  });

  it("shows retries and ejection", () => {
    const root = mount(mesh, mOut(2));
    expect(mRows(root)).toEqual(["stock pod 3 · fails 60% of its calls", "without retries · 20% of calls fail", "two retries · 0.8% fail, 24% more calls to Stock"]);
    expect(mCap(root)).toBe("after 5 errors in a row, pod 3 is ejected for 30 s");
  });

  it("shows mutual TLS, the canary and the cost", () => {
    expect(mRows(mount(mesh, mOut(3)))).toEqual(["Orders → Payments · mutual TLS: each side shows a certificate", "identity · spiffe://cluster.local/ns/shop/sa/orders", "Stock → Payments · refused: only Orders may call Payments"]);
    expect(mCap(mount(mesh, mOut(3)))).toBe("certificates last 24 h and are renewed before they expire, with no code change");
    const canary = mount(mesh, mOut(4));
    expect(mRows(canary)).toEqual(["stock v1 · 95% of calls", "stock v2 · 5% of calls: 300 a minute", "v2's bug · 12 errors a minute; 240 with all traffic"]);
    expect(mRows(mount(mesh, mOut(4, { canaryPct: 100, stablePct: 0, canaryCalls: 6000, canaryErrors: 240 })))[2]).toBe("v2's bug · 240 errors a minute; 240 with all traffic");
    expect(mCap(canary)).toBe("raise v2's share as it proves itself, or set it back to 0% in one change");
    const cost = mount(mesh, mOut(5));
    expect(mRows(cost)).toEqual(["memory · 50 MB a proxy × 60 pods: 3,000 MB", "latency · 2 ms a hop, 6 ms a request", "operations · a control plane to run and upgrade"]);
    expect(mCap(cost)).toBe("sidecarless modes, such as Istio's ambient mode, cut the per-pod cost");
  });
});

const logs: BoardWidget = { kind: "custom", name: "logs" };
const ERR = [0.3, 0.3, 3.1, 0.3, 0.3, 0.3, 0.3, 0.3, 2.6, 2.8, 2.7, 0.3, 8, 8, 8, 8, 8, 8, 8, 8];
const lgOut = (logStage: number, extra: Record<string, number> = {}) => ({
  logStage, logFiles: 15, otherFiles: 13, findSec: 2700, gbPerDay: 15, requestLines: 25, thresholdPct: 2, falsePages: 0, detectSec: 300,
  ...Object.fromEntries(ERR.map((v, i) => [`err${i + 1}`, v])),
  ...Object.fromEntries(ERR.map((_, i) => [`page${i + 1}`, i + 1 === 17 ? 1 : 0])),
  ...extra,
});
const lgRows = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-logs-row")].filter((r) => !r.hidden).map((r) => `${r.querySelector("em")!.textContent} · ${r.querySelector("span")!.textContent}`);
const lgCap = (root: HTMLElement) => root.querySelector(".tx-ms-logs-cap")!.textContent;
const lgChart = (root: HTMLElement) => root.querySelector<HTMLElement>(".tx-ms-chart")!;
const lgBars = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-chart i")];

describe("logs widget", () => {
  it("shows log files scattered over pods", () => {
    const root = mount(logs, lgOut(0));
    expect(lgRows(root)).toEqual(["orders-7f9c · orders.log on its own pod", "payments-2b1d · payments.log on its own pod", "and 13 more · a replaced pod's file is gone with it"]);
    expect(lgCap(root)).toBe("finding one failed checkout: about 45 min of ssh and grep");
    expect(lgChart(root).hidden).toBe(true);
  });

  it("shows structured lines in one store, then one request's lines by its id", () => {
    const one = mount(logs, lgOut(1));
    expect(lgRows(one)).toEqual(['payments · {"level":"error","service":"payments","msg":"card declined"}', 'orders · {"level":"info","service":"orders","msg":"order 7001 created"}']);
    expect(lgCap(one)).toBe("15 GB of logs a day, all in one store");
    const id = mount(logs, lgOut(2));
    expect(lgRows(id)).toEqual(["14:02:07.120 gateway · r-8f2a POST /checkout", "14:02:07.135 orders · r-8f2a order 7001 created", "14:02:07.410 payments · r-8f2a card declined"]);
    expect(lgCap(id)).toBe("one search, requestId = r-8f2a: all 25 lines, in order");
  });

  it("draws the error rate as 20 bars, scaled to 10%, with the incident and blips over the line", () => {
    const root = mount(logs, lgOut(3));
    expect(lgRows(root)).toEqual([]);
    expect(lgChart(root).hidden).toBe(false);
    const bars = lgBars(root);
    expect(bars).toHaveLength(20);
    expect(bars.map((b) => b.style.height)).toEqual(ERR.map((v) => `${v * 10}%`));
    expect(bars.map((b) => b.dataset.hot)).toEqual(ERR.map((v) => (v > 2 ? "1" : "0")));
    expect(root.querySelector<HTMLElement>(".tx-ms-chart-line")!.hidden).toBe(true);
    expect(lgCap(root)).toBe("Payments' error rate, minute by minute: two short blips, then an incident from minute 13");
  });

  it("adds the alert line and marks the minutes that paged", () => {
    const root = mount(logs, lgOut(4));
    const line = root.querySelector<HTMLElement>(".tx-ms-chart-line")!;
    expect(line.hidden).toBe(false);
    expect(line.style.bottom).toBe("20%");
    expect(lgBars(root).flatMap((b, i) => (b.dataset.page === "1" ? [i + 1] : []))).toEqual([17]);
    expect(lgCap(root)).toBe("dashed: the 2% alert line; red: a page. False pages: 0; the incident paged after 5 min");
  });
});

const trace: BoardWidget = { kind: "custom", name: "trace" };
const SEQ = [[0, 1830], [10, 1810], [20, 40], [70, 70], [150, 1620], [160, 1590], [1780, 30]];
const tOut = (traceStage: number, extra: Record<string, number> = {}) => ({
  traceStage, totalMs: 1830, fastTotalMs: 240, ordersP99Ms: 1810, paymentsP99Ms: 1620, parTotalMs: 1740, savedMs: 90, slowSelfMs: 1590, slowSpan: 6, slowSharePct: 2, payFastMs: 30,
  fullMb: 7000, headMb: 70, tailMb: 209, slowPerDay: 40_000, headSlowKept: 400, tailSlowKept: 40_000, samplePct: 1,
  ...Object.fromEntries(SEQ.flatMap(([s, dur], i) => [[`s${i + 1}StartMs`, s], [`s${i + 1}DurMs`, dur]])),
  ...extra,
});
const tRows = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-tr-row")].filter((r) => !r.hidden).map((r) => `${r.querySelector("em")!.textContent} · ${r.querySelector("span")!.textContent}`);
const tSpans = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-span")].filter((r) => !r.hidden);
const tCap = (root: HTMLElement) => root.querySelector(".tx-ms-tr-cap")!.textContent;

describe("trace widget", () => {
  it("shows the dashboards' numbers before there's a trace", () => {
    const root = mount(trace, tOut(0));
    expect(tRows(root)).toEqual(["gateway p99 · 1830 ms", "orders p99 · 1810 ms", "payments p99 · 1620 ms"]);
    expect(tSpans(root)).toHaveLength(0);
    expect(tCap(root)).toBe("each waits on the one below it, so whose own time is it? The fraud scorer has no dashboard here");
  });

  it("draws the spans as a waterfall, positioned from the outputs, with the slow hop marked", () => {
    const root = mount(trace, tOut(1));
    const spans = tSpans(root);
    expect(spans.map((s) => s.querySelector("em")!.textContent)).toEqual(["gateway", "orders", "pricing", "stock", "payments", "fraud-check", "shipping-quote"]);
    expect(spans.map((s) => s.dataset.depth)).toEqual(["0", "1", "2", "2", "2", "3", "2"]);
    expect(spans.map((s) => s.querySelector("b")!.textContent)).toEqual(["1830 ms", "1810 ms", "40 ms", "70 ms", "1620 ms", "1590 ms", "30 ms"]);
    const bar = (i: number) => spans[i]!.querySelector<HTMLElement>("span i")!;
    expect([bar(0).style.left, bar(0).style.width]).toEqual(["0%", "100%"]);
    expect([bar(5).style.left, bar(5).style.width]).toEqual(["8.7%", "86.9%"]);
    expect(spans.map((s) => s.dataset.slow)).toEqual(["0", "0", "0", "0", "0", "1", "0"]);
    expect(tRows(root)).toEqual([]);
    expect(tCap(root)).toBe("slow hop: fraud-check, 1590 ms of its own out of 1830 ms");
  });

  it("shows the traceparent header, then the parallel waterfall", () => {
    const ctx = mount(trace, tOut(2));
    expect(tRows(ctx)).toEqual(["traceparent · 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01", "trace id · 4bf92f3577b34da6a3ce929d0e0e4736, the same in every span", "parent id · 00f067aa0ba902b7, the caller's span, new at each hop"]);
    expect(tCap(ctx)).toBe("a service that drops the header starts a new trace, and the waterfall breaks in two");
    const par = mount(trace, tOut(3, { s1DurMs: 1740, s4StartMs: 20, s7StartMs: 20, s5StartMs: 100, s6StartMs: 110 }));
    expect(tSpans(par)).toHaveLength(7);
    expect(tCap(par)).toBe("pricing, stock and the shipping quote at once: 1740 ms, 90 ms sooner");
  });

  it("compares head and tail sampling, then joins metrics, traces and logs", () => {
    const smp = mount(trace, tOut(4));
    expect(tRows(smp)).toEqual(["head: keep 1% · 70 MB a day; slow traces kept: 400 of 40,000", "tail: slow ones + 1% · 209 MB a day; slow traces kept: 40,000", "keep everything · 7,000 MB a day, and every span still reaches the collector"]);
    expect(tCap(smp)).toBe("decide at the start and most slow traces are gone; decide at the end and you keep them");
    const joined = mount(trace, tOut(5));
    expect(tRows(joined)).toEqual(["metric · checkout p99 at 1830 ms", "exemplar · links the spike to trace 4bf92f35…", "logs · every line with that trace id"]);
    expect(tCap(joined)).toBe("metrics say something's wrong; the trace says where; the logs say why");
  });
});

describe("Microservices widgets after the cleanup", () => {
  it("wire: the frame header and the instance count come from the model", () => {
    const wire: BoardWidget = { kind: "custom", name: "wire" };
    expect(mount(wire, wOut(1, { frameBytes: 7 })).querySelector(".tx-ms-wire-cap")!.textContent).toMatch(/plus 7 bytes of framing/);
    expect(mount(wire, wOut(3, { stockInstances: 4 })).querySelector(".tx-ms-wire-cap")!.textContent).toMatch(/of 4 instances idle/);
  });

  it("logs: the error-rate chart is labelled from 0% to its 10% top", () => {
    const root = mount({ kind: "custom", name: "logs" }, { logStage: 3, thresholdPct: 2 });
    expect([...root.querySelectorAll(".tx-ms-chart-scale span")].map((s) => s.textContent)).toEqual(["10%", "0%"]);
  });
});

describe("Microservices widgets read the model's numbers", () => {
  it("changes: the crossing count and the deploys come from the model", () => {
    const byLayer = mount(changes, { split: 0, changesPerWeek: 20, crossPct: 10, layerDeploys: 61 });
    expect(chgCap(byLayer)).toBe("20 changes, each through all 3 layers: 61 deploys");
    const byCap = mount(changes, { split: 1, changesPerWeek: 20, crossPct: 10, capCoordinated: 3, capDeploys: 23 });
    expect(cells(byCap).filter((c) => c === "2")).toHaveLength(3);
    expect(chgCap(byCap)).toBe("3 of 20 changes cross two areas: 23 deploys");
  });

  it("contexts: the team count comes from the model", () => {
    const root = mount({ kind: "custom", name: "contexts" }, { contextStage: 0, contexts: 3 });
    expect(root.querySelector(".tx-ms-ctx-card.one b")!.textContent).toBe("Product · 3 teams");
  });

  it("chain: the timeout shows when the model says checkouts time out", () => {
    const chain: BoardWidget = { kind: "custom", name: "chain" };
    const base = { async: 0, ordersMs: 30, paymentMs: 400, stockMs: 120, emailMs: 1500, publishMs: 5, timeoutMs: 2000 };
    const quiet = mount(chain, { ...base, checkoutMs: 2050, timeoutPct: 0 });
    expect(quiet.querySelector(".tx-ms-chn-track")!.classList.contains("over")).toBe(false);
    const late = mount(chain, { ...base, checkoutMs: 1900, timeoutPct: 100 });
    expect(late.querySelector(".tx-ms-chn-track")!.classList.contains("over")).toBe(true);
    expect(late.querySelector(".tx-ms-chn-cap")!.textContent).toBe("1900 ms needed; the gateway gives up at 2000 ms");
  });
});
