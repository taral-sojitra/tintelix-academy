# Microservices subject: design

Date: 2026-12-25. After Linux PR 7 (#164) Taral said "Next"; the agreed order is SQL → APIs → Linux →
Microservices. The first reply set out this design and his next "Next" approved it. Standing instruction: write
code and open PRs without stopping for review; he reviews at the end.

## Intent

"Services that call each other, fail, retry and trace their way to an answer." Microservices is the last Phase 2
subject. Its lessons follow the Tintelix Shop after System Design split it into services (Orders, Payments, Stock,
Shipping, Email), so a learner who did System Design meets the same boxes and prices (₹).

## Goals, non-goals, anti-goals

- **Goals:** the HLD's 19 lessons in 6 modules on /microservices; 15 new diagram lessons; the four shared System
  Design lessons linked, not copied; every number on screen comes from the lesson's model.
- **Non-goals:** Practice questions and Design Lab (not built yet); real `docker` or `kubectl` commands; changes
  to the shared System Design lessons beyond linking to them.
- **Anti-goals:** repeating what System Design or APIs already teach (see "Overlaps"); numbers that don't come
  from the model; animations that show an order the pattern doesn't follow.

## Already decided (HLD, "Microservices: 19 lessons in 6 modules")

| # | Module | Lesson | Builds on |
|---|---|---|---|
| 1 | Foundations | Monolith vs microservices (shared, SD 27) | — |
| 2 | Foundations | Service boundaries (DDD) | 1 |
| 3 | Foundations | Database per service | 2, SD 12 |
| 4 | Communication | Sync vs async communication | 1, SD 22 |
| 5 | Communication | REST vs gRPC | API 7, API 19 |
| 6 | Communication | API gateway (shared, SD 26) | — |
| 7 | Communication | Service discovery | SD 8 |
| 8 | Communication | Load balancing (shared, SD 6) | — |
| 9 | Events | Kafka and RabbitMQ | SD 22 |
| 10 | Events | Event-driven architecture | 4, 9 |
| 11 | Events | Saga pattern | 3, 10, SD 21 |
| 12 | Events | CQRS | 10 |
| 13 | Events | Event sourcing | 12 |
| 14 | Resilience | Timeouts, retries and circuit breakers (shared, SD 28) | — |
| 15 | Deploying | Docker | Linux 12 |
| 16 | Deploying | Kubernetes | 7, 15, Linux 13 |
| 17 | Deploying | Service mesh | 14, 16 |
| 18 | Observability | Logging and monitoring | 1 |
| 19 | Observability | Distributed tracing | 18 |

Diagram lessons on the System scene: boxes, lines and moving requests, plus trace waterfalls and metric charts for
the Observability lessons. Message brokers, service registries and circuit breakers join the components catalogue.

## Overlaps (found while reading the code)

- **Saga:** System Design's distributed-transactions lesson already has a saga step. Lesson 11 goes further:
  orchestration against choreography, and a compensation that itself fails.
- **REST vs gRPC:** APIs' gRPC lesson covers the .proto contract, field numbers and streaming. Lesson 5 is about
  calls between services: deadlines passed down a call chain, one HTTP/2 connection carrying many calls, and why a
  browser needs a gateway in front of gRPC.
- **Kafka and RabbitMQ:** System Design's message-queues lesson covers queues and dead letters. Lesson 9 is about
  the difference: a queue deletes a message once it's acknowledged; a log keeps it for every reader to replay.

## Approaches considered

1. **Board lessons, like Networks (chosen).** Each lesson is a declarative `board` scene (nodes, wires, flows,
   modes, tiles, widgets) with a model, steps, Try it controls and a cheatsheet. Pictures a board can't draw are
   custom widgets in a new `packages/stage/src/board/ms-widgets.ts`, merged into the board's registry.
2. **Hand-written scene kinds, like the early System Design lessons.** More freedom per picture, but each lesson
   needs its own scene and router code; Networks showed boards are enough and cheaper to check.
3. **Terminal lessons for Docker and Kubernetes,** reusing the Linux practice shell. More hands-on, but about
   double the work for those two lessons and not what the HLD's lesson-page table says. Left for later.

## The design

- **Lesson shape (every new lesson):** the problem first, then the idea, then the fix; a failure you can watch;
  a recap step; 1–2 Try it sliders; a cheatsheet; model tests that pin every number the steps quote. About six
  steps, as in Networks.
- **Ids** `ms-<slug>`; slugs unprefixed; hook titles ≤ 40 characters, written up front for all 19.
- **Shared lessons** are subject entries with `home: "system-design"`; lists link to `/system-design/<slug>`, and
  Home counts each once (the mechanism Networks added).
- **Components:** PR 2 adds `service-registry`, PR 3 `message-broker`, PR 5 `circuit-breaker`.
- **Checks:** the existing content checks (quoted outputs exist, nodes inside bounds, flows on known wires); a
  Microservices content test like Networks'; one smoke flow per module; the stage audit walks Microservices too.

## Build order (one PR per module)

1. **PR 1:** the subject with all 19 entries (4 shared, linked) and lessons 2–3: Service boundaries, Database per
   service.
2. **PR 2:** Sync vs async, REST vs gRPC, Service discovery; the service-registry component.
3. **PR 3:** Kafka and RabbitMQ, Event-driven architecture; the message-broker component.
4. **PR 4:** Saga, CQRS, Event sourcing.
5. **PR 5:** Docker, Kubernetes, Service mesh (Resilience is the shared lesson only); the circuit-breaker component.
6. **PR 6:** Logging and monitoring, Distributed tracing, with the span-waterfall and metric-chart widgets;
   Microservices complete at 19 of 19.

## Left to the builder

Each lesson's model numbers, scene layout, widget pictures and step wording, within the rules above; any number
from outside the model is ruled and recorded in that PR's ledger.
