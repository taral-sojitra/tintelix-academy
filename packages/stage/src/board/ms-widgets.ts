import type { Outputs } from "@tintelix/schema";
import { formatOutput } from "@tintelix/schema/format";
import type { Custom } from "./widgets";

const num = (d: Outputs, name: string, fallback: number) => (Number.isFinite(d[name]) ? d[name]! : fallback);
const setText = (el: Element, text: string) => {
  if (el.textContent !== text) el.textContent = text;
};
const plain = (v: number) => formatOutput("n", v);
/** An output, formatted by its name's suffix. */
const fmt = (d: Outputs, name: string) => formatOutput(name, num(d, name, 0));

/** The changes grid holds at most this many cells: a busy week for one shop. */
const CHG_MAX = 40;

/** `count` of the cells 0 to n − 1, scattered through the grid: steps of a stride that shares no factor with n. */
function scatter(n: number, count: number): Set<number> {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const stride = [7, 11, 13, 3, 1].find((s) => gcd(s, n) === 1)!;
  return new Set(Array.from({ length: count }, (_, k) => (3 + k * stride) % n));
}

/** "Product" as each context sees it; together, the one shared model's fields. */
const CONTEXTS: [string, string[]][] = [
  ["Catalog", ["name", "photos", "description"]],
  ["Stock", ["SKU", "count"]],
  ["Shipping", ["weight", "size"]],
  ["Orders", ["price", "GST rate"]],
];

/**
 * The database lesson's close-up in each `schemaStage`: the table's heading, then two lines as [who, what,
 * broken?]; numbers come from the outputs.
 */
const SCHEMA: ((d: Outputs) => { head: string; rows: [string, string, boolean][]; cap: string })[] = [
  () => ({
    head: "orders (id, address, total) · shared",
    rows: [["Orders", "INSERT INTO orders (id, address, total) …", false], ["Shipping", "SELECT address FROM orders WHERE id = 7001", false]],
    cap: "Orders writes it, Shipping reads it: one table, two teams",
  }),
  (d) => ({
    head: "orders (id, delivery_address, total) · shared",
    rows: [["Orders", "ALTER TABLE orders RENAME address TO delivery_address", false], ["Shipping", 'ERROR: column "address" does not exist', true]],
    cap: `${formatOutput("failedShipments", num(d, "failedShipments", 0))} orders can't ship until the fix (${formatOutput("fixMin", num(d, "fixMin", 0))} min)`,
  }),
  () => ({
    head: "orders (id, delivery_address, total) · Orders only",
    rows: [["Shipping", "GET /orders/7001", false], ["Orders", '{ "id": 7001, "address": "12 MG Road, Pune" }', false]],
    cap: "the table changed; the API's answer didn't",
  }),
  (d) => ({
    head: "shipments (order_id, address) · Shipping's copy",
    rows: [["Orders", 'publishes AddressChanged { "orderId": 7001, … }', false], ["Shipping", `updates its copy ${formatOutput("eventLagMs", num(d, "eventLagMs", 0))} later`, false]],
    cap: `for ${formatOutput("eventLagMs", num(d, "eventLagMs", 0))} the two copies differ`,
  }),
  (d) => ({
    head: "support screen · order 7001 and its delivery",
    rows: [["Orders", `GET /orders/7001 · ${formatOutput("ordersMs", num(d, "ordersMs", 0))}`, false], ["Shipping", `GET /shipments?order=7001 · ${formatOutput("shippingMs", num(d, "shippingMs", 0))}`, false]],
    cap: `${formatOutput("ordersMs", num(d, "ordersMs", 0))} and ${formatOutput("shippingMs", num(d, "shippingMs", 0))} at once: ${formatOutput("composeMs", num(d, "composeMs", 0))}`,
  }),
];

/** The REST vs gRPC lesson's reserve call: its JSON body and its gRPC frame (the lesson's model test checks both). */
const RESERVE_JSON = '{"orderId":7001,"sku":"TSH-RED-M","quantity":2}';
const RESERVE_FRAME = "00 00 00 00 10 08 d9 36 12 09 54 53 48 2d 52 45 44 2d 4d 18 02";
const whole = (d: Outputs, name: string) => String(Math.round(num(d, name, 0)));

/** What one call carries in each `wireStage`: three [label, text] rows and a caption. */
const WIRE: ((d: Outputs) => { rows: [string, string][]; cap: string })[] = [
  (d) => ({
    rows: [["request", "POST /stock/reservations HTTP/1.1"], ["header", "Content-Type: application/json"], ["body", RESERVE_JSON]],
    cap: `${formatOutput("jsonBytes", num(d, "jsonBytes", 0))} bytes of JSON; headers sent as text with every call`,
  }),
  (d) => ({
    rows: [["request", ":path /stock.v1.Stock/Reserve"], ["header", "content-type: application/grpc"], ["body", RESERVE_FRAME]],
    cap: `${formatOutput("protoBytes", num(d, "protoBytes", 0))} bytes, plus ${fmt(d, "frameBytes")} bytes of framing; repeated headers shrink to a few bytes`,
  }),
  (d) => ({
    rows: [["gateway", `to Orders · grpc-timeout: ${whole(d, "deadlineMs")}m`], ["Orders", `to Stock · grpc-timeout: ${whole(d, "stockBudgetMs")}m`], ["Stock", `stops at ${fmt(d, "stockBudgetMs")} if not done`]],
    cap: `with REST, Stock would work on for ${fmt(d, "restWastedMs")} after the gateway gave up`,
  }),
  (d) => ({
    rows: [1, 2, 3].map((n): [string, string] => [`Stock ${n}`, `${fmt(d, `share${n}Pct`)} of calls`]),
    cap: `one connection per Orders instance: ${formatOutput("idleInstances", num(d, "idleInstances", 0))} of ${fmt(d, "stockInstances")} instances idle`,
  }),
  (d) => ({
    rows: [1, 2, 3].map((n): [string, string] => [`Stock ${n}`, `${fmt(d, `share${n}Pct`)} of calls`]),
    cap: `each call balanced on its own: ${fmt(d, "busiestPct")} each`,
  }),
];

/** Payments' instances: [name, address]; the old addresses a config file still lists. */
const PAYMENTS: [string, string][] = [["Payments 1", "10.0.2.31:8080"], ["Payments 2", "10.0.2.32:8080"], ["Payments 3", "10.0.2.33:8080"]];
const OLD_PAYMENTS = ["10.0.2.15:8080", "10.0.2.16:8080", "10.0.2.17:8080"];

/** Where Orders finds Payments in each `registryStage`: up to three [who, what, broken?] rows and a caption. */
const ADDRESSES: ((d: Outputs) => { rows: [string, string, boolean][]; cap: string })[] = [
  () => ({
    rows: [["config", `payments = ${OLD_PAYMENTS.join(", ")}`, true], ["running", PAYMENTS.map(([, a]) => a).join(", "), false]],
    cap: "the file still lists the old addresses",
  }),
  (d) => ({ rows: PAYMENTS.map(([n, a]): [string, string, boolean] => [n, `${a} · healthy`, false]), cap: `Orders caches this list for ${formatOutput("cacheSec", num(d, "cacheSec", 0))}` }),
  (d) => ({
    rows: PAYMENTS.map(([n, a], i): [string, string, boolean] => (i === 2 ? [n, `${a} · crashed, no heartbeat`, true] : [n, `${a} · healthy`, false])),
    cap: `dropped after ${formatOutput("ttlSec", num(d, "ttlSec", 0))}; Orders' copy can be ${formatOutput("cacheSec", num(d, "cacheSec", 0))} older`,
  }),
  (d) => ADDRESSES[2]!(d),
  () => ({
    rows: [["Orders asks", "payments.shop.svc.cluster.local", false], ["DNS answers", "10.96.0.20, one stable address", false], ["kube-proxy", "each new connection to a healthy instance", false]],
    cap: "the platform keeps the list; Orders knows one name",
  }),
];

/** Inside the broker in each `logStage` 0–3: up to three [label, text] rows and a caption (stage 4 draws lanes). */
const LOG: ((d: Outputs) => { rows: [string, string][]; cap: string })[] = [
  (d) => ({
    rows: [["exchange", "orders · key order.placed"], ["queue email", `waiting ${fmt(d, "rabbitStored")} · deleted on ack`], ["queue loyalty", `waiting ${fmt(d, "rabbitStored")} · deleted on ack`]],
    cap: "a message lives until its reader acknowledges it",
  }),
  (d) => ({
    rows: [["queue email", `waiting ${fmt(d, "rabbitStored")} · deleted on ack`], ["queue loyalty", `waiting ${fmt(d, "rabbitStored")} · deleted on ack`], ["queue analytics", "new · starts empty"]],
    cap: "every earlier order was deleted on ack",
  }),
  (d) => ({
    rows: [
      ["topic orders", `${fmt(d, "storedMsgs")} messages, ${fmt(d, "retentionDays")}-day retention`],
      ["Email", `offset ${fmt(d, "headOffset")} · up to date`],
      ["Loyalty", `offset ${fmt(d, "loyaltyOffset")} · ${fmt(d, "loyaltyLag")} behind`],
    ],
    cap: "reading doesn't delete: each reader keeps its own offset",
  }),
  (d) => ({
    rows: [
      ["topic orders", `${fmt(d, "storedMsgs")} messages, ${fmt(d, "retentionDays")}-day retention`],
      ["Analytics", `offset ${fmt(d, "oldestOffset")} → ${fmt(d, "headOffset")} · replaying`],
      ["Email", `offset ${fmt(d, "headOffset")} · up to date`],
    ],
    cap: `${fmt(d, "storedMsgs")} messages in about ${fmt(d, "replaySec")} at Analytics' ${fmt(d, "readRate")} a minute`,
  }),
];
/** The partitions view draws at most this many lanes. */
const LANES_MAX = 12;

/** The events up close in each `eventStage`: up to three [label, text] rows and a caption. */
const EVENTS: ((d: Outputs) => { rows: [string, string][]; cap: string })[] = [
  (d) => ({ rows: [["Orders calls", "Payments, Stock, Email, Loyalty"], ["a new reader", "change Orders, test, redeploy"]], cap: `Orders knows ${fmt(d, "syncKnows")} services` }),
  (d) => ({
    rows: [["published", "OrderPlaced"], ["subscribers", "Payments, Stock, Email, Loyalty, Recommendations"]],
    cap: `Orders knows ${fmt(d, "eventKnows")} of them; Recommendations joined without a change to Orders`,
  }),
  () => ({ rows: [["1", "OrderPlaced → Payments"], ["2", "PaymentTaken → Stock"], ["3", "StockReserved → Email"]], cap: "no one runs the whole flow: each service reacts to the last event" }),
  (d) => ({
    rows: [["thin", "type, eventId, orderId"], ["fat", "type, eventId, orderId, customerId, items, total, address"]],
    cap: `thin: ${fmt(d, "thinBytes")} bytes, then ${fmt(d, "callbackRate")} calls back to Orders a minute; fat: ${fmt(d, "fatBytes")} bytes, no calls back`,
  }),
  (d) => ({ rows: [["event 9f3c", "OrderPlaced 7001, delivered twice"], ["Email", "sent the receipt twice"]], cap: `${fmt(d, "dupPerDay")} duplicates a day at ${fmt(d, "dupPct")} redelivery` }),
  (d) => ({ rows: [["event 9f3c", "OrderPlaced 7001, delivered twice"], ["Email", "seen 9f3c already · skipped"]], cap: `duplicates acted on: ${fmt(d, "dupActed")}` }),
];

type Tone = "done" | "failed" | "undone" | "";

/** Lesson 11's saga in each `sagaStage`: up to three [label, text, tone] rows and a caption. */
const SAGA: ((d: Outputs) => { rows: [string, string, Tone][]; cap: string })[] = [
  (d) => ({
    rows: [["1", "ChargeCard · Payments: done", "done"], ["2", "ReserveStock · Stock: done", "done"], ["3", "BookCourier · Shipping: failed", "failed"]],
    cap: `${fmt(d, "halfDone")} orders a day charged and reserved, never shipped`,
  }),
  (d) => ({
    rows: [["3", "BookCourier · Shipping: failed", "failed"], ["2", "ReleaseStock · Stock: undone", "undone"], ["1", "RefundCard · Payments: undone", "undone"]],
    cap: `order cancelled, not half done; ${fmt(d, "compensationsPerDay")} compensations a day`,
  }),
  () => ({
    rows: [["saga 7001", "step 3, BookCourier: failed", "failed"], ["now", "ReleaseStock, then RefundCard", "undone"], ["kept in", "the orchestrator's own table", ""]],
    cap: "after a crash, the orchestrator carries on from the recorded step",
  }),
  (d) => ({
    rows: [["ShippingFailed", "Stock releases the items", "undone"], ["StockReleased", "Payments refunds the card", "undone"], ["PaymentRefunded", "Orders cancels the order", "undone"]],
    cap: `no one runs the undo: ${fmt(d, "choreoParts")} services each know their part`,
  }),
  (d) => ({
    rows: [["RefundCard 7001", "provider down, retry in 1 min", "failed"], ["backoff", "1, 2, 4, 8, 16 min, key saga-7001", "undone"]],
    cap: `refunds hit: ${fmt(d, "refundsHit")}; left for a person: ${fmt(d, "parkedRefunds")}`,
  }),
];

/** Lesson 12's reads and writes in each `cqrsStage`: up to three [label, text] rows and a caption. */
const CQRS: ((d: Outputs) => { rows: [string, string][]; cap: string })[] = [
  (d) => ({
    rows: [["query", "JOIN orders, order_items, products, customers"], ["each view", `${fmt(d, "joinMs")}, ${fmt(d, "viewsPerMin")} views a minute`]],
    cap: `${fmt(d, "joinSec")} of database work a minute, on the database that takes the writes`,
  }),
  (d) => ({
    rows: [["command", `PlaceOrder → write model, ${fmt(d, "joinTables")} tables`], ["query", `my-orders/501 → rows for 501, no join, ${fmt(d, "readMs")}`]],
    cap: `${fmt(d, "readSec")} of read work a minute, down from ${fmt(d, "joinSec")}`,
  }),
  (d) => ({
    rows: [["OrderPlaced 7001", "My orders: a row for customer 501"], ["OrderPlaced 7001", "Ops dashboard: one more in the 18:00 hour"]],
    cap: `${fmt(d, "readModels")} read models, each kept up to date by its own projector`,
  }),
  (d) => ({
    rows: [["write", "order 7001 saved"], [`+${fmt(d, "exampleReadMs")}`, "My orders read: no 7001 yet"], [`+${fmt(d, "lagMs")}`, "projector adds 7001"]],
    cap: `${fmt(d, "missingPct")} of shoppers look before it lands`,
  }),
  (d) => ({
    rows: [["PlaceOrder", "answers with order 7001 as saved"], ["page", `shows 7001 now; My orders catches up in ${fmt(d, "lagMs")}`]],
    cap: `shoppers who miss their own order: ${fmt(d, "missingFixedPct")}`,
  }),
];

/** An amount in rupees, grouped: ₹2,450. */
const rs = (d: Outputs, name: string) => `₹${fmt(d, name)}`;

/** Lesson 13's account in each `accountStage`: up to four [label, text] rows and a caption. */
const ACCOUNT: ((d: Outputs) => { rows: [string, string][]; cap: string })[] = [
  (d) => ({
    rows: [["accounts", `id 501, balance ${rs(d, "balance")}`], ["last change", `UPDATE accounts SET balance = ${Math.round(num(d, "balance", 0))}`]],
    cap: `how it got to ${rs(d, "balance")}: not recorded`,
  }),
  (d) => ({
    rows: [
      ["MoneyDeposited", `+${rs(d, "amt1")} → ${rs(d, "bal1")}`],
      ["MoneyWithdrawn", `−${rs(d, "amt2")} → ${rs(d, "bal2")}`],
      ["MoneyDeposited", `+${rs(d, "amt3")} → ${rs(d, "bal3")}`],
      ["MoneyWithdrawn", `−${rs(d, "amt4")} → ${rs(d, "bal4")}`],
    ],
    cap: `after AccountOpened: ${rs(d, "balance")}, worked out from the events in order`,
  }),
  (d) => ({
    rows: [["events", `${fmt(d, "eventCount")} on this account`], ["each load", `applies all ${fmt(d, "eventCount")}: ${fmt(d, "loadMs")}`]],
    cap: "every deposit adds one more to replay",
  }),
  (d) =>
    num(d, "hasSnapshot", 1) > 0
      ? {
          rows: [["snapshot", `every ${fmt(d, "snapshotEvery")} events, ${fmt(d, "snapshots")} stored`], ["each load", `at most ${fmt(d, "snapTail")} events after it: ${fmt(d, "snapLoadMs")}`]],
          cap: `was ${fmt(d, "loadMs")} replaying all ${fmt(d, "eventCount")}`,
        }
      : {
          rows: [["snapshot", `every ${fmt(d, "snapshotEvery")} events, none yet`], ["each load", `no snapshot yet: replays all ${fmt(d, "eventCount")}, ${fmt(d, "snapLoadMs")}`]],
          cap: "the account hasn't reached its first snapshot",
        },
  (d) => ({
    rows: [["statement", "each event, with its running balance"], ["spending report", "withdrawals summed by month"], [`before the ${rs(d, "amt4")} withdrawal`, `replay the events before it: ${rs(d, "bal3")}`]],
    cap: "new questions, same events",
  }),
  (d) => ({
    rows: [
      ["MoneyDeposited", `+${rs(d, "amt3")} → ${rs(d, "bal3")}`],
      ["MoneyWithdrawn", `−${rs(d, "amt4")} → ${rs(d, "bal4")}`],
      ["DepositCorrected", `−${rs(d, "correction")} → ${rs(d, "corrected")}`],
    ],
    cap: `the ${rs(d, "amt3")} should have been ${rs(d, "rightAmt")}: fixed by a new event, not an edit`,
  }),
];

/** Lesson 15's image in each `dockerStage`: up to five [label, text] rows and a caption. */
const IMAGE: ((d: Outputs) => { rows: [string, string][]; cap: string })[] = [
  (d) => ({
    rows: [["laptop", "Node 22.11, libvips 8.15, OpenSSL 3.0"], ["server", "Node 18.20, libvips 8.10, OpenSSL 1.1"]],
    cap: `${fmt(d, "envDiffs")} differences, and Orders crashes on the first photo`,
  }),
  (d) => ({
    rows: [["COPY . .", `${fmt(d, "appMb")} MB`], ["RUN npm ci", `${fmt(d, "depsMb")} MB`], ["COPY package*.json", `${fmt(d, "pkgMb")} MB`], ["Node 22.11", `${fmt(d, "runtimeMb")} MB`], ["debian:bookworm-slim", `${fmt(d, "baseMb")} MB`]],
    cap: `orders:1.4, ${fmt(d, "imageMb")} MB: the same bytes on the laptop and the server`,
  }),
  (d) => ({
    rows: [
      ["COPY . . before npm ci", `a code change: ${fmt(d, "badRebuildSec")}, ${fmt(d, "badPushMb")} MB pushed`],
      ["npm ci before COPY . .", `a code change: ${fmt(d, "goodRebuildSec")}, ${fmt(d, "goodPushMb")} MB pushed`],
    ],
    cap: `${fmt(d, "buildsPerDay")} builds a day: ${fmt(d, "badDailySec")} and ${fmt(d, "badDailyMb")} MB, or ${fmt(d, "goodDailySec")} and ${fmt(d, "goodDailyMb")} MB`,
  }),
  (d) => ({
    rows: [["inside", `PID ${Math.round(num(d, "innerPid", 1))}: node server.js`], ["on the host", `PID ${Math.round(num(d, "hostPid", 0))}, a normal process`], ["its own", "files from the image, network, process list"]],
    cap: `starts in ${fmt(d, "containerStartSec")}; a virtual machine boots in ${fmt(d, "vmBootSec")}`,
  }),
  (d) => {
    const over = num(d, "overLimit", 0) > 0;
    return {
      rows: [["limit", `${fmt(d, "memLimitMb")} MB of memory (a cgroup)`], ["Orders peaks at", `${fmt(d, "peakMb")} MB: ${over ? "over the limit" : "fits"}`]],
      cap: over
        ? `killed with exit code ${Math.round(num(d, "exitCode", 137))} (128 + 9, KILL), then restarted if its restart policy says so`
        : `if every limit must fit in memory, ${fmt(d, "perHost")} like it fit on a ${fmt(d, "hostGb")} GB host`,
    };
  },
];

/** Lesson 16's cluster in each `k8sStage`: up to three [label, text] rows and a caption. */
const CLUSTER: ((d: Outputs) => { rows: [string, string][]; cap: string })[] = [
  (d) => ({
    rows: [["node-1", "orders, started with docker run"], ["node-2", "orders, started with docker run"], ["node-3", "down since 03:00; nothing moves its container"]],
    cap: `a person fixes it in about ${fmt(d, "manualFixSec")}`,
  }),
  (d) => ({
    rows: [["desired", `replicas: ${fmt(d, "replicas")} (a Deployment)`], ["running", fmt(d, "replicas")], ["control loop", "compares the two and fixes any difference"]],
    cap: "the scheduler puts each pod on a node with room for it",
  }),
  (d) => ({
    rows: [["node-3", `NotReady after ${fmt(d, "notReadySec")} without a heartbeat`], ["its pods", `moved after ${fmt(d, "evictSec")} more, by default`], ["pods left meanwhile", `${fmt(d, "leftPods")} of ${fmt(d, "replicas")}`]],
    cap: num(d, "outageSec", 0) > 0 ? `no pods left: Orders is down for ${fmt(d, "outageSec")}` : `capacity left: ${fmt(d, "capacityLeftPct")}`,
  }),
  (d) => ({
    rows: [["Service", "orders.shop.svc, one stable name"], ["ready pods", `${fmt(d, "replicas")}, each with its own IP`], ["a replaced pod", "gets a new IP; the Service follows it"]],
    cap: "a pod gets calls only once its readiness probe passes",
  }),
  (d) => ({
    rows: [["update", "orders:1.4 → 1.5, one extra pod at a time"], ["old pod", `SIGTERM, ${fmt(d, "graceSec")} to finish, then SIGKILL`], ["ready pods", `never below ${fmt(d, "minReady")} (of ${fmt(d, "replicas")})`]],
    cap: num(d, "minReady", 1) < 1 ? `the rollout takes about ${fmt(d, "rolloutSec")}, with a gap: no pod ready for a moment` : `the rollout takes about ${fmt(d, "rolloutSec")}`,
  }),
];

/** Lesson 17's mesh in each `meshStage`: up to three [label, text] rows and a caption. */
const MESH: ((d: Outputs) => { rows: [string, string][]; cap: string })[] = [
  (d) => ({
    rows: [["Orders (Node.js)", "its own retries, timeouts, TLS, metrics"], ["Payments (Java)", "the same four, another library"], ["Stock (Go)", "the same four, a third library"]],
    cap: `${fmt(d, "placesInCode")} copies of the same plumbing, in ${fmt(d, "languages")} languages`,
  }),
  (d) => ({
    rows: [["Orders → Payments", "redirected to Orders' own proxy"], ["proxy → proxy", "retries, timeouts, TLS, metrics"], ["control plane", "one config, pushed to every proxy"]],
    cap: `places to configure it: ${fmt(d, "placesInMesh")}`,
  }),
  (d) => ({
    rows: [["stock pod 3", `fails ${fmt(d, "badFailPct")} of its calls`], ["without retries", `${fmt(d, "failOncePct")} of calls fail`], ["two retries", `${fmt(d, "failRetriedPct")} fail, ${fmt(d, "extraCallsPct")} more calls to Stock`]],
    cap: `after ${fmt(d, "ejectAfter")} errors in a row, pod 3 is ejected for ${fmt(d, "ejectSec")}`,
  }),
  (d) => ({
    rows: [["Orders → Payments", "mutual TLS: each side shows a certificate"], ["identity", "spiffe://cluster.local/ns/shop/sa/orders"], ["Stock → Payments", "refused: only Orders may call Payments"]],
    cap: `certificates last ${fmt(d, "certTtlSec")} and are renewed before they expire, with no code change`,
  }),
  (d) => ({
    rows: [["stock v1", `${fmt(d, "stablePct")} of calls`], ["stock v2", `${fmt(d, "canaryPct")} of calls: ${fmt(d, "canaryCalls")} a minute`], ["v2's bug", `${fmt(d, "canaryErrors")} errors a minute; ${fmt(d, "allErrors")} with all traffic`]],
    cap: "raise v2's share as it proves itself, or set it back to 0% in one change",
  }),
  (d) => ({
    rows: [["memory", `${fmt(d, "sidecarMb")} MB a proxy × ${fmt(d, "pods")} pods: ${fmt(d, "sidecarTotalMb")} MB`], ["latency", `${fmt(d, "hopAddedMs")} a hop, ${fmt(d, "requestAddedMs")} a request`], ["operations", "a control plane to run and upgrade"]],
    cap: "sidecarless modes, such as Istio's ambient mode, cut the per-pod cost",
  }),
];

/** Lesson 18's log rows in `logStage` 0–2 (the chart takes over in 3 and 4): up to three [label, text] rows and a caption. */
const LOGS: ((d: Outputs) => { rows: [string, string][]; cap: string })[] = [
  (d) => ({
    rows: [["orders-7f9c", "orders.log on its own pod"], ["payments-2b1d", "payments.log on its own pod"], [`and ${fmt(d, "otherFiles")} more`, "a replaced pod's file is gone with it"]],
    cap: `finding one failed checkout: about ${fmt(d, "findSec")} of ssh and grep`,
  }),
  (d) => ({
    rows: [["payments", '{"level":"error","service":"payments","msg":"card declined"}'], ["orders", '{"level":"info","service":"orders","msg":"order 7001 created"}']],
    cap: `${fmt(d, "gbPerDay")} GB of logs a day, all in one store`,
  }),
  (d) => ({
    rows: [["14:02:07.120 gateway", "r-8f2a POST /checkout"], ["14:02:07.135 orders", "r-8f2a order 7001 created"], ["14:02:07.410 payments", "r-8f2a card declined"]],
    cap: `one search, requestId = r-8f2a: all ${fmt(d, "requestLines")} lines, in order`,
  }),
  () => ({ rows: [], cap: "Payments' error rate, minute by minute: two short blips, then an incident from minute 13" }),
  (d) => ({ rows: [], cap: `dashed: the ${fmt(d, "thresholdPct")} alert line; red: a page. False pages: ${fmt(d, "falsePages")}; the incident paged after ${fmt(d, "detectSec")}` }),
];
/** The chart's top: 10% errors. */
const CHART_MAX_PCT = 10;

/** Lesson 19's spans, top first, with their depth in the call tree. */
const SPANS: [label: string, depth: number][] = [["gateway", 0], ["orders", 1], ["pricing", 2], ["stock", 2], ["payments", 2], ["fraud-check", 3], ["shipping-quote", 2]];
const TRACE_ID = "4bf92f3577b34da6a3ce929d0e0e4736";
/** Lesson 19 in each `traceStage`: text rows (stages 0, 2, 4, 5) or the waterfall (1, 3), and a caption. */
const TRACE: ((d: Outputs) => { rows: [string, string][] | null; cap: string })[] = [
  (d) => ({
    rows: [["gateway p99", fmt(d, "totalMs")], ["orders p99", fmt(d, "ordersP99Ms")], ["payments p99", fmt(d, "paymentsP99Ms")]],
    cap: "each waits on the one below it, so whose own time is it? The fraud scorer has no dashboard here",
  }),
  (d) => ({ rows: null, cap: `slow hop: ${SPANS[Math.round(num(d, "slowSpan", 6)) - 1]?.[0] ?? "fraud-check"}, ${fmt(d, "slowSelfMs")} of its own out of ${fmt(d, "totalMs")}` }),
  () => ({
    rows: [["traceparent", `00-${TRACE_ID}-00f067aa0ba902b7-01`], ["trace id", `${TRACE_ID}, the same in every span`], ["parent id", "00f067aa0ba902b7, the caller's span, new at each hop"]],
    cap: "a service that drops the header starts a new trace, and the waterfall breaks in two",
  }),
  (d) => ({ rows: null, cap: `pricing, stock and the shipping quote at once: ${fmt(d, "parTotalMs")}, ${fmt(d, "savedMs")} sooner` }),
  (d) => ({
    rows: [
      [`head: keep ${fmt(d, "samplePct")}`, `${fmt(d, "headMb")} MB a day; slow traces kept: ${fmt(d, "headSlowKept")} of ${fmt(d, "slowPerDay")}`],
      [`tail: slow ones + ${fmt(d, "samplePct")}`, `${fmt(d, "tailMb")} MB a day; slow traces kept: ${fmt(d, "tailSlowKept")}`],
      ["keep everything", `${fmt(d, "fullMb")} MB a day, and every span still reaches the collector`],
    ],
    cap: "decide at the start and most slow traces are gone; decide at the end and you keep them",
  }),
  (d) => ({
    rows: [["metric", `checkout p99 at ${fmt(d, "totalMs")}`], ["exemplar", `links the spike to trace ${TRACE_ID.slice(0, 8)}…`], ["logs", "every line with that trace id"]],
    cap: "metrics say something's wrong; the trace says where; the logs say why",
  }),
];

/** Custom widgets for the Microservices lessons, merged into the board's CUSTOM registry. */
export const MS_CUSTOM: Record<string, Custom> = {
  /**
   * The week's `changesPerWeek` changes, each showing how many services it touches: all 3 layers when
   * `split` is 0; split by capability, `crossPct` of them reach a second service, spread through the week.
   */
  changes: {
    html: (key) => `<div class="tx-ms-chg" data-w="${key}"><div class="tx-ms-chg-grid">${"<i></i>".repeat(CHG_MAX)}</div><p class="tx-calc-s tx-ms-chg-cap"></p></div>`,
    paint(root, d) {
      const n = Math.min(CHG_MAX, Math.max(1, Math.round(num(d, "changesPerWeek", 20))));
      const byLayer = Math.round(num(d, "split", 0)) === 0;
      const cross = Math.min(n, Math.max(0, Math.round(num(d, "capCoordinated", 0))));
      const crossing = scatter(n, cross);
      root.querySelectorAll<HTMLElement>(".tx-ms-chg-grid i").forEach((cell, i) => {
        cell.hidden = i >= n;
        const crosses = crossing.has(i);
        const touched = byLayer ? 3 : crosses ? 2 : 1;
        cell.className = `t${touched}`;
        setText(cell, String(touched));
      });
      setText(
        root.querySelector(".tx-ms-chg-cap")!,
        byLayer ? `${plain(n)} changes, each through all 3 layers: ${fmt(d, "layerDeploys")} deploys` : `${plain(cross)} of ${plain(n)} changes cross two areas: ${fmt(d, "capDeploys")} deploys`,
      );
    },
  },
  /** "Product": one model shared by four teams (`contextStage` 0), or one per bounded context (1). */
  contexts: {
    html: (key) =>
      `<div class="tx-ms-ctx" data-w="${key}"><div class="tx-ms-ctx-card one"><b></b><p></p></div><div class="tx-ms-ctx-four">${CONTEXTS.map(() => `<div class="tx-ms-ctx-card"><b></b><p></p></div>`).join("")}</div></div>`,
    paint(root, d) {
      const split = Math.round(num(d, "contextStage", 0)) >= 1;
      const one = root.querySelector<HTMLElement>(".tx-ms-ctx-card.one")!;
      const four = root.querySelector<HTMLElement>(".tx-ms-ctx-four")!;
      one.hidden = split;
      four.hidden = !split;
      setText(one.querySelector("b")!, `Product · ${fmt(d, "contexts")} teams`);
      setText(one.querySelector("p")!, CONTEXTS.flatMap(([, f]) => f).join(" · "));
      four.querySelectorAll<HTMLElement>(".tx-ms-ctx-card").forEach((card, i) => {
        const [name, fields] = CONTEXTS[i]!;
        setText(card.querySelector("b")!, name);
        setText(card.querySelector("p")!, fields.join(" · "));
      });
    },
  },
  /**
   * One checkout as a time line: Orders' own work, then each call it waits for, Email last (`async` 0) or a
   * quick publish (1); a marker at the gateway's timeout while the checkout waits on Email.
   */
  chain: {
    html: (key) =>
      `<div class="tx-ms-chn" data-w="${key}"><div class="tx-ms-chn-track">${"<span></span>".repeat(4)}<i class="tx-ms-chn-limit"></i></div><p class="tx-ms-chn-key">${"<span></span>".repeat(4)}</p><p class="tx-calc-s tx-ms-chn-cap"></p></div>`,
    paint(root, d) {
      const async = Math.round(num(d, "async", 0)) === 1;
      const parts: [string, string][] = [["Orders", "ordersMs"], ["Payments", "paymentMs"], ["Stock", "stockMs"], async ? ["publish", "publishMs"] : ["Email", "emailMs"]];
      const total = num(d, "checkoutMs", 0);
      const timeout = num(d, "timeoutMs", 0);
      const scale = Math.max(total, timeout * 1.15, 1);
      const track = root.querySelector<HTMLElement>(".tx-ms-chn-track")!;
      const late = !async && num(d, "timeoutPct", 0) > 0;
      track.classList.toggle("over", late);
      track.querySelectorAll<HTMLElement>("span").forEach((seg, i) => {
        seg.style.width = `${((num(d, parts[i]![1], 0) / scale) * 100).toFixed(2)}%`;
        seg.className = `p${i}`;
      });
      root.querySelectorAll<HTMLElement>(".tx-ms-chn-key span").forEach((key, i) => {
        const [name, out] = parts[i]!;
        key.className = `p${i}`;
        setText(key, `${name} ${fmt(d, out)}`);
      });
      const limit = root.querySelector<HTMLElement>(".tx-ms-chn-limit")!;
      limit.hidden = async;
      limit.style.left = `${((timeout / scale) * 100).toFixed(2)}%`;
      setText(
        root.querySelector(".tx-ms-chn-cap")!,
        async ? `${fmt(d, "checkoutMs")} for one checkout; email reads it later` : late ? `${fmt(d, "checkoutMs")} needed; the gateway gives up at ${fmt(d, "timeoutMs")}` : `${fmt(d, "checkoutMs")} for one checkout`,
      );
    },
  },
  /** What one Orders → Stock call carries: the REST text, the gRPC bytes, the deadline header, the balancing. */
  wire: {
    html: (key) => `<div class="tx-ms-wire" data-w="${key}">${'<p class="tx-ms-wire-row"><em></em><span></span></p>'.repeat(3)}<p class="tx-calc-s tx-ms-wire-cap"></p></div>`,
    paint(root, d) {
      const view = WIRE[Math.min(WIRE.length - 1, Math.max(0, Math.round(num(d, "wireStage", 0))))]!(d);
      root.querySelectorAll<HTMLElement>(".tx-ms-wire-row").forEach((row, i) => {
        const [label, text] = view.rows[i]!;
        setText(row.querySelector("em")!, label);
        setText(row.querySelector("span")!, text);
      });
      setText(root.querySelector(".tx-ms-wire-cap")!, view.cap);
    },
  },
  /** Orders' address book for Payments: a config file, the registry's list, a crashed instance, one stable name. */
  addresses: {
    html: (key) => `<div class="tx-ms-adr" data-w="${key}">${'<p class="tx-ms-adr-row"><em></em><span></span></p>'.repeat(3)}<p class="tx-calc-s tx-ms-adr-cap"></p></div>`,
    paint(root, d) {
      const view = ADDRESSES[Math.min(ADDRESSES.length - 1, Math.max(0, Math.round(num(d, "registryStage", 0))))]!(d);
      root.querySelectorAll<HTMLElement>(".tx-ms-adr-row").forEach((row, i) => {
        const r = view.rows[i];
        row.hidden = !r;
        if (!r) return;
        row.classList.toggle("bad", r[2]);
        setText(row.querySelector("em")!, r[0]);
        setText(row.querySelector("span")!, r[1]);
      });
      setText(root.querySelector(".tx-ms-adr-cap")!, view.cap);
    },
  },
  /**
   * Inside the broker: RabbitMQ's queues (stages 0–1), Kafka's log and each reader's offset (2–3), then the
   * topic's partitions shared out to a consumer group's busy consumers, with the idle ones named (4).
   */
  log: {
    html: (key) =>
      `<div class="tx-ms-log" data-w="${key}"><div class="tx-ms-log-rows">${'<p class="tx-ms-log-row"><em></em><span></span></p>'.repeat(3)}</div><div class="tx-ms-log-lanes">${"<i></i>".repeat(LANES_MAX)}</div><p class="tx-ms-log-idle"></p><p class="tx-calc-s tx-ms-log-cap"></p></div>`,
    paint(root, d) {
      const stage = Math.min(4, Math.max(0, Math.round(num(d, "logStage", 0))));
      const rows = root.querySelector<HTMLElement>(".tx-ms-log-rows")!;
      const lanes = root.querySelector<HTMLElement>(".tx-ms-log-lanes")!;
      const idle = root.querySelector<HTMLElement>(".tx-ms-log-idle")!;
      rows.hidden = stage === 4;
      lanes.hidden = stage !== 4;
      if (stage < 4) {
        idle.hidden = true;
        const view = LOG[stage]!(d);
        rows.querySelectorAll<HTMLElement>(".tx-ms-log-row").forEach((row, i) => {
          const [label, text] = view.rows[i]!;
          setText(row.querySelector("em")!, label);
          setText(row.querySelector("span")!, text);
        });
        setText(root.querySelector(".tx-ms-log-cap")!, view.cap);
        return;
      }
      const partitions = Math.min(LANES_MAX, Math.max(1, Math.round(num(d, "partitions", 1))));
      const active = Math.max(1, Math.round(num(d, "activeConsumers", 1)));
      const consumers = Math.round(num(d, "consumers", 1));
      const idleCount = Math.round(num(d, "idleConsumers", 0));
      lanes.querySelectorAll<HTMLElement>("i").forEach((lane, i) => {
        lane.hidden = i >= partitions;
        setText(lane, `p${i} · c${(i % active) + 1}`);
      });
      idle.hidden = idleCount <= 0;
      setText(idle, idleCount === 1 ? `c${consumers} idle` : `c${consumers - idleCount + 1}–c${consumers} idle`);
      setText(root.querySelector(".tx-ms-log-cap")!, `consumers busy: ${fmt(d, "activeConsumers")} of ${fmt(d, "consumers")}; order kept within each partition`);
    },
  },
  /** Lesson 11's saga: each step and its undo, who runs the undo, and a refund that fails. */
  saga: {
    html: (key) => `<div class="tx-ms-saga" data-w="${key}">${'<p class="tx-ms-saga-row"><em></em><span></span></p>'.repeat(3)}<p class="tx-calc-s tx-ms-saga-cap"></p></div>`,
    paint(root, d) {
      const view = SAGA[Math.min(SAGA.length - 1, Math.max(0, Math.round(num(d, "sagaStage", 0))))]!(d);
      root.querySelectorAll<HTMLElement>(".tx-ms-saga-row").forEach((row, i) => {
        const r = view.rows[i];
        row.hidden = !r;
        if (!r) return;
        setText(row.querySelector("em")!, r[0]);
        setText(row.querySelector("span")!, r[1]);
        if (row.dataset.tone !== r[2]) row.dataset.tone = r[2];
      });
      setText(root.querySelector(".tx-ms-saga-cap")!, view.cap);
    },
  },
  /** Lesson 12's reads and writes: the join, the split, projections, lag and reading your own writes. */
  cqrs: {
    html: (key) => `<div class="tx-ms-cq" data-w="${key}">${'<p class="tx-ms-cq-row"><em></em><span></span></p>'.repeat(3)}<p class="tx-calc-s tx-ms-cq-cap"></p></div>`,
    paint(root, d) {
      const view = CQRS[Math.min(CQRS.length - 1, Math.max(0, Math.round(num(d, "cqrsStage", 0))))]!(d);
      root.querySelectorAll<HTMLElement>(".tx-ms-cq-row").forEach((row, i) => {
        const r = view.rows[i];
        row.hidden = !r;
        if (!r) return;
        setText(row.querySelector("em")!, r[0]);
        setText(row.querySelector("span")!, r[1]);
      });
      setText(root.querySelector(".tx-ms-cq-cap")!, view.cap);
    },
  },
  /** Lesson 13's account: the stored total, the events, replay, snapshots, projections and corrections. */
  account: {
    html: (key) => `<div class="tx-ms-acct" data-w="${key}">${'<p class="tx-ms-acct-row"><em></em><span></span></p>'.repeat(4)}<p class="tx-calc-s tx-ms-acct-cap"></p></div>`,
    paint(root, d) {
      const view = ACCOUNT[Math.min(ACCOUNT.length - 1, Math.max(0, Math.round(num(d, "accountStage", 0))))]!(d);
      root.querySelectorAll<HTMLElement>(".tx-ms-acct-row").forEach((row, i) => {
        const r = view.rows[i];
        row.hidden = !r;
        if (!r) return;
        setText(row.querySelector("em")!, r[0]);
        setText(row.querySelector("span")!, r[1]);
      });
      setText(root.querySelector(".tx-ms-acct-cap")!, view.cap);
    },
  },
  /** Lesson 15's image: version drift, the layers, layer order, the container as a process, memory limits. */
  image: {
    html: (key) => `<div class="tx-ms-img" data-w="${key}">${'<p class="tx-ms-img-row"><em></em><span></span></p>'.repeat(5)}<p class="tx-calc-s tx-ms-img-cap"></p></div>`,
    paint(root, d) {
      const view = IMAGE[Math.min(IMAGE.length - 1, Math.max(0, Math.round(num(d, "dockerStage", 0))))]!(d);
      root.querySelectorAll<HTMLElement>(".tx-ms-img-row").forEach((row, i) => {
        const r = view.rows[i];
        row.hidden = !r;
        if (!r) return;
        setText(row.querySelector("em")!, r[0]);
        setText(row.querySelector("span")!, r[1]);
      });
      setText(root.querySelector(".tx-ms-img-cap")!, view.cap);
    },
  },
  /** Lesson 16's cluster: by hand, desired state, a node failing, the Service and a rolling update. */
  cluster: {
    html: (key) => `<div class="tx-ms-k8s" data-w="${key}">${'<p class="tx-ms-k8s-row"><em></em><span></span></p>'.repeat(3)}<p class="tx-calc-s tx-ms-k8s-cap"></p></div>`,
    paint(root, d) {
      const view = CLUSTER[Math.min(CLUSTER.length - 1, Math.max(0, Math.round(num(d, "k8sStage", 0))))]!(d);
      root.querySelectorAll<HTMLElement>(".tx-ms-k8s-row").forEach((row, i) => {
        const r = view.rows[i];
        row.hidden = !r;
        if (!r) return;
        setText(row.querySelector("em")!, r[0]);
        setText(row.querySelector("span")!, r[1]);
      });
      setText(root.querySelector(".tx-ms-k8s-cap")!, view.cap);
    },
  },
  /** Lesson 17's mesh: plumbing in the code, sidecars, retries, mutual TLS, a canary, and the cost. */
  mesh: {
    html: (key) => `<div class="tx-ms-mesh" data-w="${key}">${'<p class="tx-ms-mesh-row"><em></em><span></span></p>'.repeat(3)}<p class="tx-calc-s tx-ms-mesh-cap"></p></div>`,
    paint(root, d) {
      const view = MESH[Math.min(MESH.length - 1, Math.max(0, Math.round(num(d, "meshStage", 0))))]!(d);
      root.querySelectorAll<HTMLElement>(".tx-ms-mesh-row").forEach((row, i) => {
        const r = view.rows[i];
        row.hidden = !r;
        if (!r) return;
        setText(row.querySelector("em")!, r[0]);
        setText(row.querySelector("span")!, r[1]);
      });
      setText(root.querySelector(".tx-ms-mesh-cap")!, view.cap);
    },
  },
  /** Lesson 18: scattered logs, structured lines, one request's lines, then a 20-minute error chart with an alert. */
  logs: {
    html: (key) =>
      `<div class="tx-ms-logs" data-w="${key}">${'<p class="tx-ms-logs-row"><em></em><span></span></p>'.repeat(3)}` +
      `<div class="tx-ms-chart" hidden><p class="tx-ms-chart-scale"><span>${formatOutput("maxPct", CHART_MAX_PCT)}</span><span>${formatOutput("minPct", 0)}</span></p>${"<i></i>".repeat(20)}<b class="tx-ms-chart-line" hidden></b></div><p class="tx-calc-s tx-ms-logs-cap"></p></div>`,
    paint(root, d) {
      const stage = Math.min(LOGS.length - 1, Math.max(0, Math.round(num(d, "logStage", 0))));
      const view = LOGS[stage]!(d);
      root.querySelectorAll<HTMLElement>(".tx-ms-logs-row").forEach((row, i) => {
        const r = view.rows[i];
        row.hidden = !r;
        if (!r) return;
        setText(row.querySelector("em")!, r[0]);
        setText(row.querySelector("span")!, r[1]);
      });
      const chart = root.querySelector<HTMLElement>(".tx-ms-chart")!;
      chart.hidden = stage < 3;
      const threshold = num(d, "thresholdPct", 2);
      chart.querySelectorAll<HTMLElement>("i").forEach((bar, m) => {
        const v = num(d, `err${m + 1}`, 0);
        const height = `${Math.min(100, Math.round((v / CHART_MAX_PCT) * 1000) / 10)}%`;
        if (bar.style.height !== height) bar.style.height = height;
        const hot = v > threshold ? "1" : "0";
        if (bar.dataset.hot !== hot) bar.dataset.hot = hot;
        const page = stage === 4 && num(d, `page${m + 1}`, 0) > 0 ? "1" : "0";
        if (bar.dataset.page !== page) bar.dataset.page = page;
      });
      const line = chart.querySelector<HTMLElement>(".tx-ms-chart-line")!;
      line.hidden = stage !== 4;
      const bottom = `${(threshold / CHART_MAX_PCT) * 100}%`;
      if (line.style.bottom !== bottom) line.style.bottom = bottom;
      setText(root.querySelector(".tx-ms-logs-cap")!, view.cap);
    },
  },
  /** Lesson 19: the dashboards, a trace's waterfall of spans, the traceparent header, sampling, and the three joined. */
  trace: {
    html: (key) =>
      `<div class="tx-ms-tr" data-w="${key}">${'<p class="tx-ms-tr-row"><em></em><span></span></p>'.repeat(3)}` +
      SPANS.map(([label, depth]) => `<p class="tx-ms-span" data-depth="${depth}" hidden><em>${label}</em><span><i></i></span><b></b></p>`).join("") +
      `<p class="tx-calc-s tx-ms-tr-cap"></p></div>`,
    paint(root, d) {
      const view = TRACE[Math.min(TRACE.length - 1, Math.max(0, Math.round(num(d, "traceStage", 0))))]!(d);
      root.querySelectorAll<HTMLElement>(".tx-ms-tr-row").forEach((row, i) => {
        const r = view.rows?.[i];
        row.hidden = !r;
        if (!r) return;
        setText(row.querySelector("em")!, r[0]);
        setText(row.querySelector("span")!, r[1]);
      });
      const total = Math.max(1, num(d, "s1DurMs", 1));
      const slow = Math.round(num(d, "slowSpan", 6));
      const pct = (v: number) => `${Math.round((v / total) * 1000) / 10}%`;
      root.querySelectorAll<HTMLElement>(".tx-ms-span").forEach((row, k) => {
        row.hidden = view.rows !== null;
        if (row.hidden) return;
        const bar = row.querySelector<HTMLElement>("span i")!;
        const left = pct(num(d, `s${k + 1}StartMs`, 0));
        const width = pct(num(d, `s${k + 1}DurMs`, 0));
        if (bar.style.left !== left) bar.style.left = left;
        if (bar.style.width !== width) bar.style.width = width;
        setText(row.querySelector("b")!, fmt(d, `s${k + 1}DurMs`));
        const isSlow = k + 1 === slow ? "1" : "0";
        if (row.dataset.slow !== isSlow) row.dataset.slow = isSlow;
      });
      setText(root.querySelector(".tx-ms-tr-cap")!, view.cap);
    },
  },
  /** Lesson 10's events up close: who Orders calls, who subscribes, the chain, thin and fat, duplicates. */
  events: {
    html: (key) => `<div class="tx-ms-evt" data-w="${key}">${'<p class="tx-ms-evt-row"><em></em><span></span></p>'.repeat(3)}<p class="tx-calc-s tx-ms-evt-cap"></p></div>`,
    paint(root, d) {
      const view = EVENTS[Math.min(EVENTS.length - 1, Math.max(0, Math.round(num(d, "eventStage", 0))))]!(d);
      root.querySelectorAll<HTMLElement>(".tx-ms-evt-row").forEach((row, i) => {
        const r = view.rows[i];
        row.hidden = !r;
        if (!r) return;
        setText(row.querySelector("em")!, r[0]);
        setText(row.querySelector("span")!, r[1]);
      });
      setText(root.querySelector(".tx-ms-evt-cap")!, view.cap);
    },
  },
  /** A close-up of the data: the shared table, the rename that breaks Shipping, the API, the event, the two calls. */
  schema: {
    html: (key) =>
      `<div class="tx-ms-sch" data-w="${key}"><p class="tx-ms-sch-head"></p>${'<p class="tx-ms-sch-row"><em></em><span></span></p>'.repeat(2)}<p class="tx-calc-s tx-ms-sch-cap"></p></div>`,
    paint(root, d) {
      const stage = Math.min(SCHEMA.length - 1, Math.max(0, Math.round(num(d, "schemaStage", 0))));
      const view = SCHEMA[stage]!(d);
      setText(root.querySelector(".tx-ms-sch-head")!, view.head);
      root.querySelectorAll<HTMLElement>(".tx-ms-sch-row").forEach((row, i) => {
        const [who, what, bad] = view.rows[i]!;
        row.classList.toggle("bad", bad);
        setText(row.querySelector("em")!, who);
        setText(row.querySelector("span")!, what);
      });
      setText(root.querySelector(".tx-ms-sch-cap")!, view.cap);
    },
  },
};
