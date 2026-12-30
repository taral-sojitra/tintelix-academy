import type { Anchor, ApiLesson, DsaLesson, Lesson, ShellLesson, SqlLesson, Subject } from "@tintelix/schema";
import { apiKeysLesson } from "./apis/api-keys/lesson";
import { corsLesson } from "./apis/cors/lesson";
import { endpointsLesson } from "./apis/endpoints/lesson";
import { graphqlLesson } from "./apis/graphql/lesson";
import { grpcLesson } from "./apis/grpc/lesson";
import { headersLesson } from "./apis/headers/lesson";
import { webhooksLesson } from "./apis/webhooks/lesson";
import { idempotencyLesson } from "./apis/idempotency/lesson";
import { httpMethods } from "./apis/http-methods/lesson";
import { jsonLesson } from "./apis/json/lesson";
import { oauthJwtLesson } from "./apis/oauth-jwt/lesson";
import { openapiLesson } from "./apis/openapi/lesson";
import { paginationLesson } from "./apis/pagination/lesson";
import { parametersLesson } from "./apis/parameters/lesson";
import { rateLimitingLesson } from "./apis/rate-limiting/lesson";
import { requestAndResponse } from "./apis/request-and-response/lesson";
import { restLesson } from "./apis/rest/lesson";
import { statusCodes } from "./apis/status-codes/lesson";
import { versioningLesson } from "./apis/versioning/lesson";
import { whatIsAnApi } from "./apis/what-is-an-api/lesson";
import { components } from "./components";
import { fileSystemLesson } from "./linux/file-system/lesson";
import { lsCdPwdLesson } from "./linux/ls-cd-pwd/lesson";
import { mkdirTouchLesson } from "./linux/mkdir-touch/lesson";
import { cpMvRmLesson } from "./linux/cp-mv-rm/lesson";
import { readingFilesLesson } from "./linux/reading-files/lesson";
import { usersGroupsLesson } from "./linux/users-groups/lesson";
import { chmodLesson } from "./linux/chmod/lesson";
import { chownLesson } from "./linux/chown/lesson";
import { grepLesson } from "./linux/grep/lesson";
import { findLesson } from "./linux/find/lesson";
import { pipesLesson } from "./linux/pipes/lesson";
import { processesLesson } from "./linux/processes/lesson";
import { signalsLesson } from "./linux/signals/lesson";
import { systemdLesson } from "./linux/systemd/lesson";
import { cronLesson } from "./linux/cron/lesson";
import { environmentLesson } from "./linux/environment/lesson";
import { bashScriptingLesson } from "./linux/bash-scripting/lesson";
import { packagesLesson } from "./linux/packages/lesson";
import { sshLesson } from "./linux/ssh/lesson";
import { networkToolsLesson } from "./linux/network-tools/lesson";
import { databasePerServiceLesson } from "./microservices/database-per-service/lesson";
import { kafkaRabbitLesson } from "./microservices/kafka-rabbitmq/lesson";
import { eventDrivenLesson } from "./microservices/event-driven/lesson";
import { sagaLesson } from "./microservices/saga/lesson";
import { cqrsLesson } from "./microservices/cqrs/lesson";
import { eventSourcingLesson } from "./microservices/event-sourcing/lesson";
import { dockerLesson } from "./microservices/docker/lesson";
import { kubernetesLesson } from "./microservices/kubernetes/lesson";
import { meshLesson } from "./microservices/service-mesh/lesson";
import { loggingLesson } from "./microservices/logging-monitoring/lesson";
import { tracingLesson } from "./microservices/distributed-tracing/lesson";
import { restVsGrpcLesson } from "./microservices/rest-vs-grpc/lesson";
import { serviceBoundariesLesson } from "./microservices/service-boundaries/lesson";
import { serviceDiscoveryLesson } from "./microservices/service-discovery/lesson";
import { syncVsAsyncLesson } from "./microservices/sync-vs-async/lesson";
import { osiLesson } from "./networks/osi-model/lesson";
import { tcpIpLesson } from "./networks/tcp-ip-model/lesson";
import { ipLesson } from "./networks/ip-addressing/lesson";
import { subnetLesson } from "./networks/subnetting/lesson";
import { arpLesson } from "./networks/arp/lesson";
import { dhcpLesson } from "./networks/dhcp/lesson";
import { tcpUdpLesson } from "./networks/tcp-vs-udp/lesson";
import { handshakeLesson } from "./networks/handshake/lesson";
import { portsLesson } from "./networks/ports-sockets/lesson";
import { dnsLesson } from "./networks/dns/lesson";
import { httpLesson } from "./networks/http/lesson";
import { tlsLesson } from "./networks/tls/lesson";
import { switchLesson } from "./networks/switches-routers/lesson";
import { routingLesson } from "./networks/routing/lesson";
import { natLesson } from "./networks/nat/lesson";
import { firewallLesson } from "./networks/firewalls/lesson";
import { vpnLesson } from "./networks/proxies-vpns/lesson";
import { latencyLesson } from "./networks/latency/lesson";
import { bandwidthLesson } from "./networks/bandwidth/lesson";
import { appAndDatabase } from "./sql/app-and-database/lesson";
import { select } from "./sql/select/lesson";
import { where } from "./sql/where/lesson";
import { nullLesson } from "./sql/null/lesson";
import { orderBy } from "./sql/order-by/lesson";
import { distinct } from "./sql/distinct/lesson";
import { limitOffset } from "./sql/limit-offset/lesson";
import { aggregates } from "./sql/aggregates/lesson";
import { groupBy } from "./sql/group-by/lesson";
import { having } from "./sql/having/lesson";
import { caseWhen } from "./sql/case-when/lesson";
import { dates } from "./sql/dates/lesson";
import { queryOrder } from "./sql/query-order/lesson";
import { leftJoinWhere } from "./sql/left-join-where/lesson";
import { otherJoins } from "./sql/other-joins/lesson";
import { rowExplosion } from "./sql/row-explosion/lesson";
import { subqueries } from "./sql/subqueries/lesson";
import { correlatedExists } from "./sql/correlated-exists/lesson";
import { recursiveCte } from "./sql/recursive-cte/lesson";
import { setOperations } from "./sql/set-operations/lesson";
import { windowBasics } from "./sql/window-basics/lesson";
import { rank } from "./sql/rank/lesson";
import { runningTotals } from "./sql/running-totals/lesson";
import { lagLead } from "./sql/lag-lead/lesson";
import { upsert } from "./sql/upsert/lesson";
import { transactions } from "./sql/transactions/lesson";
import { innerJoin } from "./sql/inner-join/lesson";
import { leftJoin } from "./sql/left-join/lesson";
import { cte } from "./sql/cte/lesson";
import { rowNumber } from "./sql/row-number/lesson";
import { insert } from "./sql/insert/lesson";
import { update } from "./sql/update/lesson";
import { remove } from "./sql/delete/lesson";
import { createTable } from "./sql/create-table/lesson";
import { constraints } from "./sql/constraints/lesson";
import { foreignKeys } from "./sql/foreign-keys/lesson";
import { alterTable } from "./sql/alter-table/lesson";
import { createIndex } from "./sql/create-index/lesson";
import { queryPlan } from "./sql/query-plan/lesson";
import { compositeIndex } from "./sql/composite-index/lesson";
import { indexCost } from "./sql/index-cost/lesson";
import { sqlInjection } from "./sql/sql-injection/lesson";
import { nPlusOne } from "./sql/n-plus-one/lesson";
import { twoUsers } from "./sql/two-users/lesson";
import { liveSchema } from "./sql/live-schema/lesson";
import { normalization } from "./sql/normalization/lesson";
import { manyToMany } from "./sql/many-to-many/lesson";
import { choosingKeys } from "./sql/choosing-keys/lesson";
import { views } from "./sql/views/lesson";
import { dropTable } from "./sql/drop-table/lesson";
import { truncate } from "./sql/truncate/lesson";
import { subjects } from "./subjects";
import { parseListing, trace, type Algo } from "@tintelix/dsa";
import { dsaCode as allDsaCode, dsaLessons as allDsaLessons } from "./dsa";
import { bugAlgos as allBugAlgos, bugQuestions as allBugQuestions, guidedQuestions as allGuidedQuestions } from "./practice";
import { LEETCODE as allLeetCode } from "./dsa/leetcode";
import { caching } from "./system-design/caching/lesson";
import { cdn } from "./system-design/cdn/lesson";
import { latencyPercentiles } from "./system-design/latency-percentiles/lesson";
import { queueing } from "./system-design/queueing/lesson";
import { apiGateway } from "./system-design/api-gateway/lesson";
import { availability } from "./system-design/availability/lesson";
import { estimation } from "./system-design/estimation/lesson";
import { scaling } from "./system-design/scaling/lesson";
import { loadBalancing } from "./system-design/load-balancing/lesson";
import { healthChecks } from "./system-design/health-checks/lesson";
import { proxies } from "./system-design/proxies/lesson";
import { bloomFilters } from "./system-design/bloom-filters/lesson";
import { capTheorem } from "./system-design/cap-theorem/lesson";
import { consistencyModels } from "./system-design/consistency-models/lesson";
import { distributedTransactions } from "./system-design/distributed-transactions/lesson";
import { consistentHashing } from "./system-design/consistent-hashing/lesson";
import { fanOut } from "./system-design/fan-out/lesson";
import { idempotency } from "./system-design/idempotency/lesson";
import { indexing } from "./system-design/indexing/lesson";
import { messageQueues } from "./system-design/message-queues/lesson";
import { monolithVsMicroservices } from "./system-design/monolith-vs-microservices/lesson";
import { objectStorage } from "./system-design/object-storage/lesson";
import { rateLimiting } from "./system-design/rate-limiting/lesson";
import { leaderElection } from "./system-design/leader-election/lesson";
import { multiRegion } from "./system-design/multi-region/lesson";
import { designMethod } from "./system-design/design-method/lesson";
import { urlShortener } from "./system-design/url-shortener/lesson";
import { uniqueIds } from "./system-design/unique-ids/lesson";
import { keyValueStore } from "./system-design/key-value-store/lesson";
import { distributedRateLimiter } from "./system-design/distributed-rate-limiter/lesson";
import { webCrawler } from "./system-design/web-crawler/lesson";
import { searchEngine } from "./system-design/search-engine/lesson";
import { searchAutocomplete } from "./system-design/search-autocomplete/lesson";
import { notificationService } from "./system-design/notification-service/lesson";
import { photoFeed } from "./system-design/photo-feed/lesson";
import { chatApp } from "./system-design/chat-app/lesson";
import { proximityService } from "./system-design/proximity-service/lesson";
import { nearbyFriends } from "./system-design/nearby-friends/lesson";
import { rideHailing } from "./system-design/ride-hailing/lesson";
import { mapsNavigation } from "./system-design/maps-navigation/lesson";
import { videoStreaming } from "./system-design/video-streaming/lesson";
import { fileSync } from "./system-design/file-sync/lesson";
import { objectStoreInternals } from "./system-design/object-store-internals/lesson";
import { emailService } from "./system-design/email-service/lesson";
import { messageQueueDesign } from "./system-design/message-queue-design/lesson";
import { metricsAlerting } from "./system-design/metrics-alerting/lesson";
import { clickAggregation } from "./system-design/click-aggregation/lesson";
import { leaderboard } from "./system-design/leaderboard/lesson";
import { ragServing } from "./system-design/rag-serving/lesson";
import { hotelBooking } from "./system-design/hotel-booking/lesson";
import { ordersInventory } from "./system-design/orders-inventory/lesson";
import { paymentSystem } from "./system-design/payment-system/lesson";
import { digitalWallet } from "./system-design/digital-wallet/lesson";
import { stockExchange } from "./system-design/stock-exchange/lesson";
import { replication } from "./system-design/replication/lesson";
import { retriesAndCircuitBreakers } from "./system-design/retries-and-circuit-breakers/lesson";
import { sharding } from "./system-design/sharding/lesson";
import { sqlVsNosql } from "./system-design/sql-vs-nosql/lesson";
import { statelessServices } from "./system-design/stateless-services/lesson";

export { components, subjects };
/** Lesson 5's reserve call, which the wire widget shows as text and bytes. */
export { RESERVE_FIELDS, RESERVE_JSON } from "./microservices/rest-vs-grpc/model";
export { BITS_CARD, DSA_PAGES, dsaCode, dsaLessons, FIFTY, INPUT_SIZES, isDsaPage, LEETCODE, leetcodeUrl, LISTS, WHICH_PATTERN, WHICH_PATTERN_START, type Answer, type DsaPageSlug, type FiftyEntry, type LeetCodeProblem, type ListName, type PatternQuestion } from "./dsa";

/** Every written lesson. A lesson listed in a subject but missing here is "coming soon". */
export const lessons: Lesson[] = [latencyPercentiles, queueing, availability, estimation, scaling, loadBalancing, proxies, healthChecks, statelessServices, caching, cdn, sqlVsNosql, indexing, replication, sharding, consistentHashing, bloomFilters, objectStorage, capTheorem, consistencyModels, distributedTransactions, messageQueues, idempotency, rateLimiting, fanOut, apiGateway, monolithVsMicroservices, retriesAndCircuitBreakers, leaderElection, multiRegion, designMethod, urlShortener, uniqueIds, keyValueStore, distributedRateLimiter, webCrawler, searchEngine, searchAutocomplete, notificationService, photoFeed, chatApp, proximityService, nearbyFriends, rideHailing, mapsNavigation, videoStreaming, fileSync, objectStoreInternals, emailService, messageQueueDesign, metricsAlerting, clickAggregation, leaderboard, ragServing, hotelBooking, ordersInventory, paymentSystem, digitalWallet, stockExchange, osiLesson, tcpIpLesson, ipLesson, subnetLesson, arpLesson, dhcpLesson, tcpUdpLesson, handshakeLesson, portsLesson, dnsLesson, httpLesson, tlsLesson, switchLesson, routingLesson, natLesson, firewallLesson, vpnLesson, latencyLesson, bandwidthLesson, serviceBoundariesLesson, databasePerServiceLesson, syncVsAsyncLesson, restVsGrpcLesson, serviceDiscoveryLesson, kafkaRabbitLesson, eventDrivenLesson, sagaLesson, cqrsLesson, eventSourcingLesson, dockerLesson, kubernetesLesson, meshLesson, loggingLesson, tracingLesson];

/** Every written SQL lesson (task lessons, not diagram lessons). */
export const sqlLessons: SqlLesson[] = [appAndDatabase, select, where, nullLesson, orderBy, distinct, limitOffset, aggregates, groupBy, having, caseWhen, dates, queryOrder, innerJoin, leftJoin, leftJoinWhere, otherJoins, rowExplosion, subqueries, correlatedExists, cte, recursiveCte, setOperations, windowBasics, rowNumber, rank, runningTotals, lagLead, insert, update, remove, upsert, transactions, createTable, constraints, foreignKeys, alterTable, dropTable, truncate, createIndex, queryPlan, compositeIndex, indexCost, sqlInjection, nPlusOne, twoUsers, liveSchema, normalization, manyToMany, choosingKeys, views];

export function getSqlLesson(slug: string): SqlLesson | undefined {
  return sqlLessons.find((l) => l.slug === slug);
}

/** Every written API lesson (task lessons against the mock shop). */
export const apiLessons: ApiLesson[] = [whatIsAnApi, requestAndResponse, httpMethods, statusCodes, headersLesson, jsonLesson, restLesson, endpointsLesson, parametersLesson, paginationLesson, versioningLesson, openapiLesson, apiKeysLesson, oauthJwtLesson, corsLesson, rateLimitingLesson, idempotencyLesson, graphqlLesson, grpcLesson, webhooksLesson];

export function getApiLesson(slug: string): ApiLesson | undefined {
  return apiLessons.find((l) => l.slug === slug);
}

/** Every written Linux lesson (task lessons in the practice shell). */
export const linuxLessons: ShellLesson[] = [fileSystemLesson, lsCdPwdLesson, mkdirTouchLesson, cpMvRmLesson, readingFilesLesson, usersGroupsLesson, chmodLesson, chownLesson, grepLesson, findLesson, pipesLesson, processesLesson, signalsLesson, systemdLesson, cronLesson, environmentLesson, bashScriptingLesson, packagesLesson, sshLesson, networkToolsLesson];

export function getLinuxLesson(slug: string): ShellLesson | undefined {
  return linuxLessons.find((l) => l.slug === slug);
}

/** A written DSA lesson by slug. */
export function getDsaLesson(slug: string): DsaLesson | undefined {
  return allDsaLessons.find((l) => l.slug === slug);
}

export function getSubject(id: string): Subject | undefined {
  return subjects.find((s) => s.id === id);
}

export function getLesson(subject: string, slug: string): Lesson | undefined {
  return lessons.find((l) => l.home === subject && l.slug === slug);
}

/** What a lesson card or the continue card needs, from either kind of lesson. */
export interface LessonFacts {
  title: string;
  topic: string;
  promise: string;
  minutes: number;
  /** Steps of a diagram lesson, or tasks of a SQL, API or Linux lesson. */
  steps: number;
  unit: "step" | "task";
}

export function lessonFacts(subject: string, slug: string): LessonFacts | undefined {
  const d = getLesson(subject, slug);
  if (d) return { title: d.title, topic: d.topic, promise: d.promise, minutes: d.minutes, steps: d.steps.length, unit: "step" };
  const s = subject === "sql" ? getSqlLesson(slug) : undefined;
  if (s) return { title: s.title, topic: s.topic, promise: s.promise, minutes: s.minutes, steps: s.tasks.length, unit: "task" };
  const p = subject === "apis" ? getApiLesson(slug) : undefined;
  if (p) return { title: p.title, topic: p.topic, promise: p.promise, minutes: p.minutes, steps: p.tasks.length, unit: "task" };
  const x = subject === "linux" ? getLinuxLesson(slug) : undefined;
  if (x) return { title: x.title, topic: x.topic, promise: x.promise, minutes: x.minutes, steps: x.tasks.length, unit: "task" };
  const a = subject === "dsa" ? getDsaLesson(slug) : undefined;
  if (a) return { title: a.title, topic: a.topic, promise: a.promise, minutes: a.minutes, steps: a.steps.length, unit: "step" };
  return undefined;
}

export interface LessonSummary {
  id: string;
  slug: string;
  topic: string;
  title?: string;
  summary: string;
  module: string;
  order: number;
  available: boolean;
  /** The subject the lesson lives in: this one, or another for a shared lesson. */
  home: string;
  /** Where the lesson's page is. */
  href: string;
}

/** Lessons of a subject in teaching order, numbered from 1. */
export function lessonSummaries(subjectId: string): LessonSummary[] {
  const subject = getSubject(subjectId);
  if (!subject) return [];
  let order = 0;
  return subject.modules.flatMap((m) =>
    m.lessons.map((stub) => ({
      id: stub.id,
      slug: stub.slug,
      topic: stub.topic,
      ...(stub.title ? { title: stub.title } : {}),
      summary: stub.summary,
      module: m.title,
      order: ++order,
      available: [lessons, sqlLessons, apiLessons, linuxLessons, allDsaLessons].some((written) => written.some((l) => l.id === stub.id)),
      home: stub.home ?? subjectId,
      href: `/${stub.home ?? subjectId}/${stub.slug}`,
    })),
  );
}

export { bugAlgos, bugQuestions, guidedQuestions, learnCards, practiceQuestions } from "./practice";

/** Every written lesson of every kind, by id: its subject's name, topic, page and step ids in order. */
export function lessonSteps(): Map<string, { subject: string; topic: string; href: string; steps: string[] }> {
  const name = new Map<string, string>(subjects.map((s) => [s.id, s.title]));
  const out = new Map<string, { subject: string; topic: string; href: string; steps: string[] }>();
  const add = (l: { id: string; home: string; slug: string; topic: string }, steps: { id: string }[]) =>
    out.set(l.id, { subject: name.get(l.home) ?? l.home, topic: l.topic, href: `/${l.home}/${l.slug}`, steps: steps.map((s) => s.id) });
  for (const l of lessons) add(l, l.steps);
  for (const l of [...sqlLessons, ...apiLessons, ...linuxLessons]) add(l, l.walk);
  for (const l of allDsaLessons) add(l, l.steps);
  return out;
}

/** A lesson prediction as a Practice card: what its step shows and asks. `id` is "<lesson id>/<step id>". */
export interface PredictionCard {
  lessonId: string;
  stepId: string;
  title: string;
  body: string;
  code: string;
  ask: string;
  options: string[];
  answer: number;
  why: string;
}

/** A DSA prediction as a Practice card: what its card needs to trace the run and pause where the lesson does. */
export interface DsaPredictionCard {
  lessonId: string;
  slug: string;
  stepId: string;
  title: string;
  /** The step's run, or the lesson's first, as the lesson page plays it. */
  run: string;
  /** The step's preset, or the lesson's first. */
  preset: string;
  at: Anchor;
  ask: string;
  options: string[];
  answer: number;
}

/** The card for a DSA prediction, or null when the id names no DSA predict step. */
export function dsaPredictionCard(id: string): DsaPredictionCard | null {
  const [lessonId, stepId] = id.split("/");
  const lesson = allDsaLessons.find((l) => l.id === lessonId);
  const step = lesson?.steps.find((s) => s.id === stepId);
  if (!lesson || !step?.predict) return null;
  const { at, ask, options, answer } = step.predict;
  return { lessonId: lesson.id, slug: lesson.slug, stepId: step.id, title: step.title, run: step.run ?? Object.keys(lesson.runs)[0]!, preset: step.preset ?? lesson.presets[0]!.id, at, ask, options, answer };
}

/** The card for a SQL, API or Linux prediction, or null when the id names no predict step. */
export function predictionCard(id: string): PredictionCard | null {
  const [lessonId, stepId] = id.split("/");
  const lesson = [...sqlLessons, ...apiLessons, ...linuxLessons].find((l) => l.id === lessonId);
  const step = (lesson?.walk as { id: string; title: string; body: string; sql?: string; request?: string; commands?: string; predict?: { ask: string; options: string[]; answer: number; why: string } }[] | undefined)?.find((s) => s.id === stepId);
  if (!lesson || !step?.predict) return null;
  const { ask, options, answer, why } = step.predict;
  return { lessonId: lesson.id, stepId: step.id, title: step.title, body: step.body, code: step.sql ?? step.request ?? step.commands ?? "", ask, options, answer, why };
}

/**
 * A lesson listing with one change made: `from` must be found exactly once and `to` must be one line. The rest of the
 * listing, site marks included, is kept as it is.
 */
export function patchListing(src: string, from: string, to: string): string {
  const found = src.split(from).length - 1;
  if (found !== 1) throw new Error(`the change's text is found ${found} times in the listing: ${from}`);
  if (from.includes("\n") || to.includes("\n")) throw new Error("a change must stay on one line");
  return src.replace(from, () => to);
}

/** A Find the bug question as a Practice card: what its card needs to show the changed code and trace the buggy run. */
export interface DsaBugCard {
  id: string;
  lessonId: string;
  slug: string;
  stepId: string;
  /** The lesson run whose code is changed; its algorithm gives the right answer. */
  run: string;
  /** What the code should do. */
  prompt: string;
  why: string;
  /** The input it fails on, and its label: a lesson preset's, or the bug's own. */
  label: string;
  input: Record<string, unknown>;
  /** The buggy run, traced by the card for its picture. */
  algo: Algo;
  /** The run's listings with the change made, site marks kept. */
  listings: Record<"ts" | "py", string>;
  /** Per language: the changed line's number, and that line as changed and as the lesson has it (marks dropped). */
  lines: Record<"ts" | "py", { bad: number; wrong: string; right: string }>;
}

/** The card for a Find the bug question, or null when the id names none. Throws when a change can't be made. */
export function dsaBugCard(id: string): DsaBugCard | null {
  const q = allBugQuestions.find((x) => x.id === id);
  const lesson = q && allDsaLessons.find((l) => l.id === q.lesson);
  if (!q || q.type !== "bug" || !lesson) return null;
  const run = lesson.runs[q.run]!;
  const preset = q.preset ? lesson.presets.find((p) => p.id === q.preset)! : null;
  const listings = { ts: "", py: "" };
  const lines = {} as DsaBugCard["lines"];
  for (const lang of ["ts", "py"] as const) {
    const src = allDsaCode[lesson.slug]!.listings[run.listing]![lang];
    const [from, to] = q.change[lang];
    listings[lang] = patchListing(src, from, to);
    const bad = parseListing(listings[lang], lang).sites.bad?.[0] ?? 0;
    lines[lang] = { bad, wrong: parseListing(listings[lang], lang).lines[bad - 1]?.trim() ?? "", right: parseListing(src, lang).lines[bad - 1]?.trim() ?? "" };
  }
  return {
    id: q.id,
    lessonId: lesson.id,
    slug: lesson.slug,
    stepId: q.step,
    run: q.run,
    prompt: q.prompt,
    why: q.why,
    label: preset ? preset.label : q.input!.label,
    input: preset ? preset.input : q.input!.value,
    algo: allBugAlgos[q.id]!,
    listings,
    lines,
  };
}

/** A guided solve as a Practice card: its seven checkpoints, with the edge and test answers taken from the real run. */
export interface DsaGuidedCard {
  id: string;
  lessonId: string;
  slug: string;
  stepId: string;
  /** The lesson's run: its code is the code checkpoint's, and it plays the test. */
  run: string;
  /** The problem, as the lesson states it. */
  prompt: string;
  /** `related`: the problem is a related one, not the lesson's own. */
  problem: { slug: string; title: string; related: boolean };
  restate: { options: string[]; answer: number; why: string };
  clarify: { options: string[]; answer: number[]; why: string };
  /** Options as values, the right one first (the card shuffles). */
  edge: { label: string; options: unknown[]; why: string };
  /** `approach`: the brute force the question times, in words. */
  brute: { options: string[]; answer: number; why: string; approach: string };
  /** Lesson topics, the lesson's own first. */
  pattern: { options: string[]; why: string };
  /** Per language: the listing's lines (marks dropped), the block to put in order (1-based), and other orders of it that work as well. */
  code: Record<"ts" | "py", { lines: string[]; from: number; to: number; also: number[][] }>;
  /** The test's input and options as values, the right one first; the run plays on it. */
  test: { label: string; input: Record<string, unknown>; options: unknown[] };
  algo: Algo;
  /** The run's listings with their site marks, to light the line that ran. */
  listings: Record<"ts" | "py", string>;
}

/** The card for a guided solve, or null when the id names none. */
export function dsaGuidedCard(id: string): DsaGuidedCard | null {
  const q = allGuidedQuestions.find((x) => x.id === id);
  const lesson = q && allDsaLessons.find((l) => l.id === q.lesson);
  if (!q || q.type !== "guided" || !lesson) return null;
  const run = lesson.runs[q.run]!;
  const code = allDsaCode[lesson.slug]!;
  const algo = code.algos[run.algo]!;
  const preset = lesson.presets.find((p) => p.id === q.edge.preset)!;
  const result = (input: Record<string, unknown>) => trace(algo, structuredClone(input)).result ?? null;
  const topic = (lessonId: string) => allDsaLessons.find((l) => l.id === lessonId)?.topic ?? lessonId;
  const listing = run.listing;
  return {
    id: q.id,
    lessonId: lesson.id,
    slug: lesson.slug,
    stepId: q.step,
    run: q.run,
    prompt: q.prompt,
    problem: { slug: q.leetcode, title: allLeetCode.find((p) => p.slug === q.leetcode)?.title ?? q.leetcode, related: q.related === true },
    restate: q.restate,
    clarify: q.clarify,
    edge: { label: q.edge.label, options: [result(preset.input), ...q.edge.wrong], why: q.edge.why },
    brute: { options: q.brute.options, answer: q.brute.answer, why: q.brute.why, approach: q.brute.approach ?? (q.brute.run ? lesson.runs[q.brute.run]!.label : "") },
    pattern: { options: [lesson.topic, ...q.pattern.misses.map(topic)], why: q.pattern.why },
    code: {
      ts: { lines: parseListing(code.listings[listing]!.ts, "ts").lines, from: q.code.ts[0], to: q.code.ts[1], also: q.code.also?.ts ?? [] },
      py: { lines: parseListing(code.listings[listing]!.py, "py").lines, from: q.code.py[0], to: q.code.py[1], also: q.code.also?.py ?? [] },
    },
    test: { label: q.test.label, input: q.test.input, options: [result(q.test.input), ...q.test.wrong] },
    algo,
    listings: code.listings[listing]!,
  };
}
