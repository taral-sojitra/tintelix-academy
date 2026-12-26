# Microservices PR 6: Observability (lessons 18 and 19) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** lessons 18 (Logging and monitoring) and 19 (Distributed tracing) play end to end, with the metric-chart and
span-waterfall widgets; /microservices shows 19 of 19 open.

**Architecture:** two board lessons like PRs 1–5; custom widgets `logs` (log lines, and a 20-minute error-rate chart
with an alert line and page markers) and `waterfall` (a trace's spans as bars) in `ms-widgets.ts`.

**Tech Stack:** TypeScript, Zod checks, Vitest (+ jsdom), Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-25-microservices-design.md`

## Global Constraints

- Lesson ids `ms-<slug>`; id, slug, topic, title and buildsOn equal the subject entry (`x:` ids drop the prefix).
- Every number on screen that depends on an input comes from the model; widgets read outputs (bar heights and
  offsets are drawn from output values; the widget does no domain arithmetic, such as deciding when an alert fires).
- Durations end in `Sec` or `Ms`; never `…PerSec`; counts that can reach 1 are written "label: {count}"; the guard
  test covers step text, notes, readouts, tiles and changed lines; widget names never collide (guard test).
- A reply never arrives before the work it reports; a float never sits on a node where its flow fails every time.
- W3C Trace Context: `traceparent: 00-<32 hex trace id>-<16 hex parent id>-<2 hex flags>`.
- Cross-references: System Design 1 latency percentiles, 51 metrics and alerting; Microservices 5 (headers carried
  down a call chain), 16 Kubernetes (replaced pods), 18 logging and monitoring.
- `tx-ms-` CSS prefix, no `!important`; commits unsigned; never run prettier; tidy dev-server files.

## Review Focus

1. Slider ends (linesPerRequest 1/40, forMin 1/8, fraudMs 100/2000, samplePct 1/20): counts whole, durations
   formatted, nothing reads "1 lines".
2. Alerts: a page fires only when the error rate has stayed above the threshold for `forMin` whole minutes; false
   pages and the real incident's delay agree with the chart at every `forMin` (model test walks the series).
3. The trace's spans nest: every child starts after its parent and ends before it, at every `fraudMs`, sequential
   and parallel (model test).
4. The slow hop named on screen is the span with the most time of its own, at every `fraudMs`.
5. Tail sampling keeps every slow trace; head sampling keeps `samplePct` of them.

---

### Task 1: lesson 18, Logging and monitoring, with the `logs` widget

**Interfaces:** Produces `loggingModel`; `loggingLesson` (id `ms-logging-monitoring`, level 2, components
`app-server`, `database`; buildsOn `monolith-vs-microservices`); widget `logs`.

Model (`defaults: { linesPerRequest: 5, forMin: 5, mode: 0 }`; 2,000,000 requests a day, 300-byte lines):
- `services` 5, `podsEach` 3, `logFiles` 15, `findSec` 2,700 ("45 min"), `logStores` 1, `centralFindSec` 5,
  `requestLines` 9; `gbPerDay` = 2e6 · services · linesPerRequest · 300 / 1e9 → 15 (1 → 3, 40 → 120).
- Metrics for Payments: `ratePerMin` 1,400, `errBasePct` 0.3, `p99Ms` 240, `scrapeSec` 15.
- A 20-minute error series (%): 0.3 everywhere except minute 3: 3.1 (a 1-minute blip), minutes 9–11: 2.6, 2.8,
  2.7 (a 3-minute blip), minutes 13–20: 8 (the incident). Outputs `err1`…`err20`; `thresholdPct` 2.
- A page fires at minute m when minutes m − forMin + 1 … m are all above the threshold and minute m − forMin is
  not (or doesn't exist): outputs `page1`…`page20` (0 or 1); `falsePages` (pages before minute 13: forMin 1 → 2,
  2–3 → 1, 4+ → 0); `detectSec` = forMin · 60 (the incident pages at minute 12 + forMin).
- Modes: 0 scattered, 1 central, 2 request id, 3 metrics, 4 alerts.

Steps: scattered-logs, central-logs (linesPerRequest), request-id, metrics (RED; SD 1 for percentiles, SD 51 for
storing them), alerts (forMin), recap. Sliders `linesPerRequest` 1–40 "Lines per request, per service";
`forMin` 1–8 "Alert after (min)".

Scene: Gateway (left), Orders, Payments, Stock, Shipping (middle), Log store (from step 2), Metrics (from step 4);
panel "Logs and metrics" (chart in modes 3 and 4).

- [ ] Failing tests (model: series, pages at every forMin, volume; widget: rows, bars, threshold, page marks;
  content) → FAIL. Implement, register, `ms-logging-monitoring` open → PASS; screenshots.
- [ ] Commit `feat(microservices): lesson 18, logging and monitoring, with the logs widget`.

### Task 2: lesson 19, Distributed tracing, with the `waterfall` widget

**Interfaces:** Produces `tracingModel`; `tracingLesson` (id `ms-distributed-tracing`, level 2, components
`app-server`; buildsOn `ms-logging-monitoring`); widget `waterfall`.

Model (`defaults: { fraudMs: 1590, samplePct: 1, mode: 0 }`); spans 1–7 = gateway, orders, pricing, stock, payments,
fraud-check (under payments), shipping-quote, with `s{i}Start` and `s{i}Dur` (ms):
- Sequential (modes 0–2, 4, 5): orders from 10; pricing 20–60; stock 70–140; payments 150 to 150 + fraudMs + 30
  with fraud-check from 160 for fraudMs; shipping-quote from payments' end + 10 for 30; orders ends 10 after it;
  gateway 10 after that → `totalMs` 1,830 at 1,590 (100 → 340, 2,000 → 2,240).
- Parallel (mode 3): pricing, stock and shipping-quote all from 20 (40, 70, 30 ms); payments from 100 →
  `parTotalMs` 1,740; `savedMs` 90.
- `slowSpan` 6 (fraud-check: the most time of its own at every fraudMs); `slowSelfMs` = fraudMs.
- Context: `traceId` shown as 4bf92f3577b34da6a3ce929d0e0e4736 (example data in the widget), 7 spans.
- Sampling: 2,000,000 requests a day, 7 spans of 500 bytes → `fullMb` 7,000 a day; `headMb` = 7,000 · samplePct /
  100 → 70; 0.5% slow → `slowPerDay` 10,000; `headSlowKept` = 10,000 · samplePct / 100 → 100; tail sampling keeps
  all slow traces and samplePct of the rest: `tailMb` → 105, `tailSlowKept` 10,000.
- Modes: 0 slow somewhere, 1 spans, 2 context, 3 parallel, 4 sampling, 5 connected.

Steps: slow-somewhere, spans (fraudMs), context (traceparent; OpenTelemetry; a dropped header splits the trace),
parallel, sampling (samplePct; head vs tail), connected (metric → trace → logs by trace id), recap. Sliders `fraudMs`
100–2000 step 50 "Fraud check takes" "ms"; `samplePct` 1–20 "Sample".

Scene: Gateway, Orders, Pricing, Stock, Payments, Shipping, Fraud check (external), Collector (from step 3); panel
"The trace".

- [ ] Failing tests (model: nesting at every fraudMs, slow span, parallel saving, sampling; widget; content) → FAIL.
  Implement, register, `ms-distributed-tracing` open → PASS; screenshots.
- [ ] Commit `feat(microservices): lesson 19, distributed tracing, with the waterfall widget`.

### Task 3: smoke flow, stage audit and full checks

- [ ] `MS_LESSONS` gains `logging-monitoring`, `distributed-tracing` (19 open); flow `ms_module6`: lesson 18
  "15" → central "15 GB" → linesPerRequest 40 → "120 GB", alerts false pages "0" → forMin 1 → "2"; lesson 19
  spans "1830 ms" → fraudMs 100 → "340 ms", parallel saved "90 ms", sampling slow kept "100" → samplePct 20 →
  "2,000"; both cheatsheets show numbers.
- [ ] Stage audit on both lessons: "0 problems". Full checks: vitest, lint, typecheck, next build, smoke
  `subject_page micro_flow ms_subject ms_module1`–`ms_module6`.
- [ ] Commit `test(web): smoke-check Microservices lessons 18 and 19`.
