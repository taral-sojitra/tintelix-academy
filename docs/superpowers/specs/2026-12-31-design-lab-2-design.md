# Design Lab, PR 2: four more challenges, shards, "one machine down" and fresh reads

Approved by Taral on 31 December 2026 ("Next" to the proposal). Builds on `2026-12-30-design-lab-design.md` (PR 1).

## Intent

PR 1 shipped the Lab with one challenge. The plan was seven more, one for each System Design module. Three of those need new kinds of part (a message queue with workers, an API gateway, a slow outside service with a circuit breaker), so the seven are split:

- **PR 2 (this):** four challenges built from the parts that already exist, plus three small new rules: database shards, a "works with any one machine down" goal and an "every read is fresh" goal. PR 1's deferred minors are folded in.
- **PR 3:** messaging, services and staying up, with their new parts.
- **PR 4:** free building, and sharing a design as a link.

Each new challenge fails without the idea its module teaches, and passes with the lesson's design.

## Goals

1. Four challenges, one each for Measuring systems, Scaling out, Data storage and Consistency (Recipe rush stands for Speed).
2. Databases can be split into **shards**.
3. A challenge can require that its design **works with any one machine down**, and the results say which machine breaks it and how.
4. A challenge can require that **every read is fresh**: no read is answered by a cache or a read replica.
5. The Lab page lists the challenges in module order, and says three more are on the way.
6. PR 1's deferred minors are fixed.

## Non-goals

- New kinds of part (PR 3) and free building or share links (PR 4).
- Routing reads to the primary while keeping replicas for failover. In the Lab, read replicas always answer reads.
- Caches that refill after a machine comes back, failures of more than one machine, or a whole region going down.
- A challenge picker showing "Challenge 3 of 8".

## Anti-goals

- A number or verdict on screen that the model doesn't back (PR 1's rule still holds).
- A challenge whose lesson design fails its own goals, or one that passes without the idea it teaches.
- Making Home heavier, or loading lessons into the Lab's code.

## Approaches considered

- **Splitting PR 2.** One PR with all seven challenges would add six new mechanics at once. Splitting at "needs a new part" keeps each PR reviewable (picked).
- **Sharding.** *A second number on the database (picked):* the box stays one box and the canvas stays simple. *Separate shard boxes:* rejected, because PR 1 allows one box per kind and the wiring would multiply.
- **One machine down.** *Re-running the model once per part with one machine taken away (picked):* it reuses the same model and gives an exact reason. *Spare-capacity arithmetic (each part ≤ (n−1)/n busy):* rejected, because it misses cache machines taking their share of cached items with them, shards with no copy left, and p99.
- **Fresh reads.** *A rule on the design (picked):* reads through a cache or a read replica fail it. *Modelling replication lag in milliseconds:* rejected, because the lesson's point is that any lag can show an old balance.

## The new rules

### Shards

- Shards are offered only on the challenges that teach them, Delivery tracking and Wallet: elsewhere, shards of one machine would pass Recipe rush with no cache and Exam results with no replicas. A saved design keeps shards only where they're offered.
- The database gets a second number, **shards**, from 1 to 8. Its machine count becomes machines **per shard**: each shard has one primary, and the rest are read replicas.
- Writes split evenly across the shards' primaries. Reads split evenly across shards. Within a shard, the replicas share the reads, or the primary takes them when the shard has only one machine.
- The database's machines toward the limit = shards × machines per shard.
- The box shows the total machines on its badge and "3 shards" under its name. Busy shows the busiest shard.
- The panel adds a **Shards** stepper (buttons "Fewer shards" and "More shards"). With more than one shard the machine stepper's label reads "Machines per shard", and the line under it reads:
  - one machine per shard: "3 shards, each one machine taking its share of reads and writes";
  - more than one: "3 shards, each with 1 primary for writes and 1 read replica".

### Works with any one machine down

When a challenge has this goal, the Lab runs the design again once for each part on the request path, with one of its machines down. Each run must still serve every request with p99 under the limit. The machine limit isn't rechecked.

| Part down | What happens |
|---|---|
| A load balancer | The others take its share. If it was the only one, users can't get in. |
| An app server, behind a balancer | The balancer stops sending it requests (the Health checks lesson), and the others take its share. |
| An app server, with no balancer | Fails: nothing moves users off a dead server. |
| A cache machine | Its share of cached items goes with it, so the hit rate drops by that share and those reads fall through to the database. If it was the only one, every read goes to the database, through App server → Database if that link is on. If it isn't, the design can't reach the database at all. |
| A database machine | One shard loses a machine. A replica becomes its primary if there was one. If the shard had only one machine, part of the data has no machine left. |

Results show "✓ Works with any one machine down", or, when the design already fails with every machine up, "✗ It doesn't hold with every machine up yet, so it can't with one down." Otherwise, the first part (in request order) that breaks it:

- "✗ With the only load balancer down: users can't get in."
- "✗ With one app server down: App server 113% busy."
- "✗ With one app server down: p99 41 ms."
- "✗ With an app server down: nothing moves users off it without a load balancer."
- "✗ With the only cache machine down: requests have no way to the database."
- "✗ With one database machine down: part of the data has no machine left."

### Every read is fresh

When a challenge has this goal, it fails if any read is answered by a cache ("✗ Some reads come from a cache, which can be a moment behind") or by a read replica ("✗ Some reads come from read replicas, which can be a moment behind"). Otherwise it shows "✓ Every read is fresh".

### Goals on the page

The goal pills and result lines appear in this order: serve every request, p99, works with one machine down, every read is fresh, machines. The Lab page's card lists the same in short: "6,300 requests a second · p99 under 35 ms · one machine down · fresh reads · at most 9 machines".

"How the numbers work" gains a paragraph on each new rule.

## The four challenges

All four start as Users → App server ×1 → Database ×1, and their goal is p99 under 35 ms. The numbers below come from the PR 1 model, extended as above.

### Measuring systems: "Exam results: 10 am" (`exam-results`)

- **Brief:** "At 10 am, exam results go live. 3.6 million students check theirs in the first ten minutes: 3,600,000 ÷ 600 seconds is 6,000 requests a second. Each student looks up only their own result, once, so a cache would answer almost nothing."
- **Traffic:** 6,000 reads, 0 writes, hit rate 0%. **Goals:** serve all, p99 under 35 ms, at most 9 machines.
- **Lesson's design:** balancer, 5 app servers, database ×3 (2 read replicas). About 27 ms on 9 machines.
- **Lessons:** Estimation, Latency percentiles, Queueing, Replication.
- **Other designs:** 4 app servers: 94% busy, p99 about 53 ms. Database ×2: the one replica 120% busy. Adding a cache: it answers nothing and the tenth machine breaks the limit.

### Scaling out: "Payments: a machine dies" (`payments-failover`)

- **Brief:** "A payments API takes 3,000 balance checks and 600 payments a second, all day. Machines fail: a disk dies, a deploy goes wrong. Keep every goal with any one machine down. Every check is for a different account, so a cache would answer almost nothing."
- **Traffic:** 3,000 reads, 600 writes, hit rate 0%. **Goals:** serve all, p99 under 35 ms, works with any one machine down, at most 8 machines.
- **Lesson's design:** 2 balancers, 4 app servers, database ×2. With any one down it still holds (worst: app servers 75% busy).
- **Lessons:** Load balancing, Health checks, Replication, Availability.
- **Other designs:** one balancer, 3 app servers, one database: fast, but the only load balancer is a single point of failure. 2 balancers, 3 app servers, database ×2: with one app server down they're 113% busy. 2 balancers, 4 app servers, one database: with it down, no machine is left.

### Data storage: "Delivery tracking" (`delivery-tracking`)

- **Brief:** "10,000 delivery riders send their location every second, and customers check where their order is 1,000 times a second. Every location is a write, and one database machine takes about 5,000 a second. A read replica copies every write, and a cache only answers reads."
- **Traffic:** 1,000 reads, 10,000 writes, hit rate 50%. **Goals:** serve all, p99 under 35 ms, at most 13 machines.
- **Lesson's design:** balancer, 9 app servers, database in 3 shards of one machine each. About 28 ms on 13 machines.
- **Lessons:** Sharding, Consistent hashing, Replication.
- **Other designs:** database ×3 in one shard: the primary 200% busy. 2 shards: 110% busy. 3 shards plus a cache: 14 machines.

### Consistency: "Wallet: never show an old balance" (`wallet-fresh`)

- **Brief:** "A wallet app shows balances 6,000 times a second, and 2,000 payments a second change them. After a payment, the very next look must show the new balance. Most people check the same balance again and again, so a cache would answer 80% of reads, but a cache or a read replica can be a moment behind the primary."
- **Traffic:** 6,000 reads, 2,000 writes, hit rate 80%. **Goals:** serve all, p99 under 35 ms, every read is fresh, at most 9 machines.
- **Lesson's design:** balancer, 6 app servers, database in 2 shards of one machine each. About 31 ms on 9 machines.
- **Lessons:** Consistency models, Replication, Caching, Sharding, CAP theorem.
- **Other designs:** balancer, 6 app servers, a cache, one database: fast and within the limit, but reads come from the cache. Database ×3: reads come from replicas, and it takes 11 machines. One database machine: 160% busy.

## PR 1's deferred minors

1. Box text no longer runs past the box: boxes are taller, and the busy line is set to fit two lines.
2. A saved design must name each part by its kind (`id` equal to `kind`); anything else falls back to the starting design.
3. The "Requests need app servers to run your code." message, which could never show, is removed; the other three stay.
4. Start over is enabled once anything differs from the starting design, positions included, and it clears a "can't connect" message.
5. Every change is saved at once, except a box being dragged, which is saved once when it's let go. A change whose save is still being written when the page is left (a reload, say) is kept in localStorage and used the next time the challenge opens.
6. On touch screens the link handle is bigger (26 px).

## Constraints

PR 1's constraints hold: no new dependencies, the site's look, every number from the model, 390 px and keyboard use, Home under 16 KB gzipped, Lab code importing only `@tintelix/content/lab`.

## Left to the builder

- How the model represents shards and one machine down internally, as long as the numbers follow the rules above.
- Exact box height and type sizes, within the site's look.
- The smoke flows' exact steps.
