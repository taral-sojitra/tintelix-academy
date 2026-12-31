# Design Lab, PR 3: messaging, services and staying up

Approved by Taral on 31 December 2026 ("Next" to the proposal). Builds on the PR 1 and PR 2 designs (`2026-12-30-design-lab-design.md`, `2026-12-31-design-lab-2-design.md`).

## Intent

The last three System Design modules each need a part the Lab doesn't have yet. This PR adds those parts, lets an app server spend different amounts of time on different requests, and adds one challenge per module. That completes the eight challenges, one for each module. PR 4 (free building and share links) stays as planned.

## Goals

1. **Message queue** and **Workers**: slow work moves off the request path.
2. **API gateway** with a per-client **rate limit** switch: a flooding client is turned away at the door.
3. **Payment partner**, an outside service fixed on the canvas, and a **circuit breaker** switch on the app servers: a slow partner no longer ties up every app server.
4. **Mixed work on app servers**: requests can take different times there, and busy counts the real time spent.
5. Three challenges: Order confirmations (Messaging and reliability), Public API: one client floods it (Services), Checkout: the partner slows down (Staying up).
6. **Each challenge offers only the parts it needs**, and the design-space test covers all eight challenges.
7. The Lab page lists eight challenges in module order, without the "more on the way" line.

## Non-goals

- Free building and share links (PR 4).
- Traffic spikes over time, retries and retry storms, timeouts without a breaker, half-open breakers, or a partner that recovers.
- New Components pages: the new parts link to their lessons instead.
- "Works with any one machine down" for the queue, workers or partner: no challenge combines them. The check treats a gateway like a load balancer and skips the others.

## Anti-goals

- PR 1 and PR 2's anti-goals hold: no number the model doesn't back, no challenge passable without its idea, no lessons in the Lab's code, no heavier Home.
- A part offered where it opens a shortcut.

## Approaches considered

- **Slow work on app servers.** *Per-request work times averaged into one queue (picked):* exact for busy, and an approximation for p99 that "How the numbers work" names. *A separate queue per kind of request:* rejected. App servers share their cores across all requests, so separate queues would understate waiting.
- **The circuit breaker.** *A switch on the App server panel (picked):* a breaker is code inside the app, not a machine. *A breaker box:* rejected, because it would be a "part" that costs no machines and does nothing on its own.
- **The rate limit.** *A switch on the gateway (picked), off at first:* the learner has to know to turn it on. *Always on:* rejected, because adding a gateway alone would then pass.
- **Which parts a challenge offers.** *A list per challenge (picked):* PR 2 showed that extra parts open shortcuts. *Every part everywhere:* rejected.

## The new parts

| Part | Workers per machine | Average work | Capacity per machine | May send to | Machines | Source |
|---|---|---|---|---|---|---|
| API gateway | 16 | 0.8 ms | 20,000 a second | App server | 1–4 | API gateway lesson: one front door for sign-in checks, routing and rate limits. Capacity and workers assumed for the Lab. |
| Message queue | 50 | 1 ms | 50,000 a second | Workers | 1–4 | Components: a message broker holds messages so the sender doesn't wait. Capacity and workers assumed for the Lab. |
| Workers | 8 | the challenge's job time (40 ms) | 200 jobs a second at 40 ms | nothing | 1–20 | Message queues lesson: workers drain the queue at their own pace. 8 at once, like an app server. |
| Payment partner | — | — | — | nothing | none (not yours) | The challenge's partner. |

- Users may send to one of a load balancer, an API gateway or app servers. A gateway spreads requests over the app servers, as a balancer does.
- App servers may also send to a message queue and to the payment partner.
- The gateway, queue and workers link to their lessons ("About this part" → `/system-design/api-gateway`, `/components#message-broker`, `/system-design/message-queues`); the partner links to `/system-design/retries-and-circuit-breakers`.
- The partner is fixed on the canvas, like Users: it can be moved but not removed, and it doesn't count toward machines.
- New boxes go at their usual places on a canvas widened to 1,120 × 420:
  - the gateway at (230, 40), above the Users wire;
  - the queue at (680, 174), between the cache and database slots;
  - workers at (905, 174);
  - the partner at (905, 40).

## The new switches

- **Rate limit** on the gateway panel: "Limit each client to 100 a second", off at first, pressed or not (`aria-pressed`). The box says "Limit on" when it's on.
- **Circuit breaker** on the App server panel, only in a challenge with a partner: "Circuit breaker on calls to the payment partner", off at first. The box says "Breaker on".

## Mixed work on app servers

- An app server's work for a request is 5 ms, plus:
  - the challenge's job (40 ms) for a write, when the app servers don't hand it to a queue with workers;
  - the partner's time for a write (2,000 ms in the challenge), unless the breaker is on. With the breaker on, the call fails at once and the request gets the fallback.
- Busy is the work arriving per machine ÷ (workers × 1,000 ms). For p99, a machine is one queue whose average work is the mix's average. Each request's own work is drawn around its own average. "How the numbers work" says this is an approximation.
- Every other part works as before. Workers spend the job's time on each job.

## Traffic

- `job` (Order confirmations): every write starts a job of `ms` milliseconds, named for the page ("email").
  - With App server → Message queue → Workers, the write hands the job to the queue (1 ms in the queue, counted in p99) and workers do it. Workers' time isn't counted in p99.
  - Without a queue the app server does it inline.
- `flood` (Public API): one client sends that many reads a second, on top of the normal traffic.
  - With a gateway's limit on, 100 a second of them go on and the rest are refused at the gateway, which still spends its work on each.
  - Otherwise all of them go on like normal reads.
  - The flood never counts toward "served" or p99, but it adds load.
- `partner` (Checkout): every write calls the partner, which takes `slowMs` (2,000 ms).

## Goals and results

- **Served** counts only normal requests.
  - Public API's pill and line: "Serve every normal request (2,400 a second)" and "✓ Serves 2,400 of 2,400 normal requests a second".
  - A second line says what happened to the flood: "The flooding client got 100 a second; 19,900 a second were refused." Or, with no limit: "The flooding client's 20,000 a second all reached the app servers."
  - Checkout's pill and line: "Answer every request (3,000 a second)" and "✓ Answers 3,000 of 3,000 a second (500 with the fallback)". With no breaker the "with the fallback" part is left out.
- **Every job is done** (a new goal, automatic when the challenge has a job).
  - Pill: "Send every email (500 a second)".
  - Line: "✓ Every email is sent (500 a second)", or "✗ Workers fall behind: 125% busy, so the queue grows without end".
  - With no queue the job is part of the write, so the goal follows "served".
- Goal order: served, p99, jobs, one machine down, fresh, machines.

## Messages when a design can't run

These add to PR 1 and PR 2's:

- "The API gateway has nowhere to send requests: connect it to app servers."
- "The message queue has no workers: connect it to workers."
- "Checkouts need the payment partner: connect app servers to it."
- When the design has a gateway, the first message names it: "Users need a way in: connect them to a load balancer, an API gateway or an app server."

## The three challenges

Each starts as Users → App server ×1 → Database ×1. Checkout also has the partner, linked from the app server. Each has p99 under 35 ms. The numbers below were checked with a prototype of this model.

### Messaging and reliability: "Order confirmations" (`order-emails`)

- **Brief:** "A shop serves 2,500 page views and takes 500 orders a second. Every order sends a confirmation email, and the email provider takes about 40 ms to accept each one. Customers shouldn't wait for it."
- **Traffic:** 2,500 reads, 500 writes, hit rate 0%, job 40 ms ("email").
- **Goals:** serve all, p99 under 35 ms, every email sent, at most 9 machines.
- **Parts offered:** load balancer, app server, database, message queue, workers.
- **Lesson's design:** balancer, 3 app servers → database, and → message queue ×1 → workers ×3. About 27 ms on 9 machines, with workers 83% busy.
- **Lessons:** Message queues, Idempotency, Fan-out.
- **Other designs:**
  - no queue: p99 over 100 ms, however many app servers (about 130 ms on 9);
  - 2 worker machines: 125% busy, emails fall behind;
  - 2 app servers: 94% busy, p99 about 52 ms.

### Services: "Public API: one client floods it" (`api-flood`)

- **Brief:** "A public API serves 2,000 reads and 400 writes a second from thousands of clients. Today one client's buggy script sends 20,000 requests a second. Keep serving everyone else."
- **Traffic:** 2,000 reads, 400 writes, hit rate 0%, flood 20,000.
- **Goals:** serve every normal request, p99 under 35 ms, at most 5 machines.
- **Parts offered:** load balancer, API gateway, app server, database.
- **Lesson's design:** API gateway ×2 with the limit on → 2 app servers → database. About 29 ms on 5 machines.
- **Lessons:** API gateway, Rate limiting.
- **Other designs:**
  - a load balancer instead of a gateway: app servers 700% busy;
  - a gateway with the limit off: the same;
  - one gateway: 112% busy.

### Staying up: "Checkout: the partner slows down" (`partner-breaker`)

- **Brief:** "A shop serves 2,500 page views and 500 checkouts a second. Each checkout calls the payment partner, which usually answers in 50 ms. Today it takes 2 seconds and then times out. Keep the shop up: a checkout can say 'payment pending, we'll email you' instead."
- **Traffic:** 2,500 reads, 500 writes, hit rate 0%, partner 2,000 ms.
- **Goals:** answer every request, p99 under 35 ms, at most 5 machines.
- **Parts offered:** load balancer, app server, database (the partner is fixed).
- **Lesson's design:** balancer, 3 app servers with the breaker on, database. About 26 ms on 5 machines.
- **Lessons:** Timeouts, retries and circuit breakers; Availability.
- **Other designs:** no breaker: 3 app servers 4,229% busy, and even 20 are 634% busy.

## Which parts each challenge offers

| Challenge | Parts in the palette |
|---|---|
| Exam results, Payments, Recipe rush, Delivery tracking, Wallet | load balancer, app server, cache, database (as now) |
| Order confirmations | load balancer, app server, database, message queue, workers |
| Public API | load balancer, API gateway, app server, database |
| Checkout | load balancer, app server, database |

A saved design keeps only parts the challenge offers (and a partner where the challenge has one); the rate limit only on a gateway, the breaker only on app servers in a challenge with a partner.

## The design-space test

PR 2's test is extended to the new parts and switches. Every design within each challenge's machine limit that passes must use the idea:

| Challenge | A pass must have |
|---|---|
| Order confirmations | a queue and workers |
| Public API | a gateway with the limit on |
| Checkout | the breaker on |

The PR 2 challenges keep their rules.

## The Lab page and "How the numbers work"

- Eight cards in module order: Exam results, Payments, Recipe rush, Delivery tracking, Wallet, Order confirmations, Public API, Checkout. The "Three more are on the way" line goes.
- "How the numbers work" lists only the parts the challenge offers, with workers per challenge ("Workers: about 200 emails a second per machine, working on 8 at once, 40 ms each on average"). It adds paragraphs on mixed work, the rate limit, the breaker and jobs, where the challenge has them.

## Dots

- Jobs travel App server → Message queue → Workers, coloured as writes.
- The flood's refused requests stop at the gateway in red.
- Writes with the breaker off go to the partner first.

## Constraints

PR 1 and PR 2's constraints hold. The wider canvas still never goes below 0.7 scale; it scrolls sideways sooner on narrow screens.

## Left to the builder

The internal shape of classes and mixed work; box sub-line wording beyond the spec's; exact dot colours for jobs and the flood.
