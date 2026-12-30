# Design Lab, PR 1: the Lab, the canvas, the load model and one challenge

Approved by Taral on 30 December 2026 ("next" to the proposal: challenges first, free building later on the same canvas, three PRs).

## Intent

Design Lab is the fifth section of Tintelix, and the only one not built: its tab sits greyed out ("Soon") in the top bar on every page. Learn teaches the parts one lesson at a time; the Lab is where a learner puts them together under pressure, the way a system design interview does. They get traffic to handle and limits to stay within, build a design from the parts the lessons use, run the load, and see what breaks and why.

## Goals (PR 1)

1. A Design Lab page (`/lab`) listing the challenges, with each one's status: not started, in progress or passed.
2. A challenge page (`/lab/<id>`) with the brief, the goals, a canvas to build on, and "Run load".
3. Building: add parts, move them, connect them, set how many machines each part stands for, and remove them. Mouse, touch and keyboard all work, and phones (390 px wide) too.
4. A load model that works out, for any design, what each part has to handle, how busy it is, whether every request is served, the p99 response time and the number of machines. Its numbers come from the lessons and the Components pages, and the ones the Lab assumes are labelled as assumptions.
5. Marking: a challenge passes when every goal is met after a run. The lesson's own design then appears next to the learner's, with links to the lessons it uses.
6. One challenge, a read-heavy recipe site, that can't be passed without a load balancer, enough app servers and a cache.
7. Designs and passes are kept in this browser, like Practice.
8. The top bar's Design Lab tab opens `/lab`.

## Non-goals (PR 1)

- More challenges (PR 2: seven more, one for each System Design module).
- Free building and sharing a design as a link (PR 3).
- More part kinds (CDN, queue, workers, shards) and more than one box of a kind. In PR 1 a design has at most one box of each kind, and its machine count is the scale.
- Practice cards from the Lab, a Home card, accounts or syncing.
- Network time between boxes, and the user's trip over the internet: p99 is time inside the servers.
- Failures (a machine dying, a region going down).

## Anti-goals

- A number on screen that no lesson, Components page or labelled assumption backs.
- A pass that the reference design wouldn't also get, or a challenge whose reference fails its own goals.
- A canvas that only works with a mouse.
- Animation that looks like the source of the numbers. The dots illustrate; the model decides.
- Making the Home page heavier (its index stays under 16 KB gzipped).

## Approaches considered

- **How the challenge works.** Taral chose challenges with goals first; a free canvas where numbers just react comes in PR 3, on the same canvas and model.
- **Drawing the canvas.**
  1. *A Lab canvas in React (picked):* HTML boxes over an SVG layer for wires and dots, reusing the stage's icons, node colours and wire curves. It fits the site's look, needs no new dependency and is easy to make keyboard- and phone-friendly.
  2. *The lesson stage player:* rejected. Its scenes are fixed diagrams with one hand-written router per lesson; a learner's design is an arbitrary graph.
  3. *A graph library (such as React Flow):* rejected. A new dependency with its own look and accessibility gaps, for a canvas with five kinds of box.
- **The numbers.**
  1. *Each machine as a queue with workers, p99 by sampling (picked):* the Queueing lesson's model (M/M/c), so near-full parts make p99 climb, which is the lesson the challenge teaches.
  2. *Busy percentages only:* rejected. It can't say anything about p99, and "fast enough" is half of every interview question.
  3. *Counting the animation's dots:* rejected. The animation is illustrative and random.

## What the learner sees

### The Design Lab page (`/lab`)

- Heading "Design Lab" and a lead: "Design systems that hold up under load. Each challenge gives you traffic and limits. Build with the parts the lessons use, run the load, and see what breaks."
- One card per challenge: title, one line, the goals in short, and its status (Not started · In progress · Passed ✓). A design that has been changed or run counts as in progress.
- Under the list: "More challenges are on the way: one for each System Design module."

### A challenge page (`/lab/<id>`)

```
Design Lab › Recipe site: dinner rush
Every evening at 7, 6,000 people a second open recipes and 300 a second save one or post a review. …
Goals:  Serve every request (6,300 a second) · p99 under 50 ms · At most 8 machines

┌ Add a part ──────┐ ┌ Canvas ─────────────────────────────────────────────┐
│ ▣ Load balancer  │ │ [Users] ──→ [App server ×1] ──→ [Database ×1]        │
│ ▣ App server     │ │                                                      │
│ ▣ Cache          │ │                                                      │
│ ▣ Database       │ └──────────────────────────────────────────────────────┘
└──────────────────┘ [Run load]  [Start over]
┌ App server (selected) ──────────────────────────────────────────────────┐
│ Runs your code. About 1,600 requests a second per machine.  About this ↗ │
│ Machines  [−] 1 [+]          Sends requests to  [Cache] [Database ✓]      │
│ [Remove]                                                                  │
└───────────────────────────────────────────────────────────────────────────┘
Results:  ✗ Serves 1,600 of 6,300 a second   ✗ p99: climbs without end   ✓ 2 machines
Overloaded: App server, 394% busy. Its line grows without end, so requests time out.
```

- **The brief** says what the site is, the traffic, and anything that decides a part's behaviour (here: "most people open the same few hundred recipes, so a cache would answer 90% of reads").
- **The starting design** is the site as it is today: Users → one App server → one Database. It fails.
- **Adding a part:** each palette button adds that part at its usual place (load balancers left of app servers, caches and databases on the right). Dragging a palette button onto the canvas adds it where it's dropped. A kind already on the canvas can't be added again (the button says "On the canvas"). Users is always there and can't be removed.
- **Selecting a part:** click or tap a box, or Tab to it and press Enter. The panel under the canvas shows:
  - its name, the one line from its Components page, its capacity per machine, and "About this part" (to `/components#<id>`);
  - **Machines**, a − / + stepper, with what that means for a database ("1 primary for writes, 2 read replicas");
  - **Sends requests to**, a toggle button for each part it may connect to that is on the canvas;
  - **Remove** (removes its links too).
- **Moving a part:** drag the box, or press the arrow keys while it's selected (10 units a press). Position is only for looks; the model ignores it.
- **Connecting:** drag from the small handle on a box's right edge to another box, or use the toggles. A link the rules don't allow isn't offered, and a drag that ends on one says why ("A cache can't send to a load balancer").
- **Run load:** shows the results and plays dots along the wires for about 5 seconds: green for reads the cache answers, amber for reads from the database, violet for writes, red for requests a full part turns away. With reduced motion there are no dots. A caption says "Dots show where requests go; the numbers come from the model." Any change after a run clears the results ("Changed since the last run").
- **Results:** each goal with ✓ or ✗ and the number, then the busiest part ("Busiest: App server, 79% busy") or the overloaded one ("Overloaded: Database, 126% busy. Its line grows without end, so requests time out."). When the busiest part is 90% busy or more but not overloaded, one more line: "Near full, requests wait in line, so p99 climbs (Queueing lesson)". Each box shows how busy it is, coloured green under 70%, amber from 70%, red from 90%, and "overloaded" from 100%. A box that no request reaches says "Not on the path: it costs machines and does nothing".
- **A design that can't run** shows why instead of results (the messages are under Rules).
- **Passed:** "Passed ✓", the lesson's design drawn read-only beside a summary of its numbers, links to the lessons it uses, and "Back to Design Lab". The pass is kept even after Start over.
- **Start over** asks once inline ("Start over? Your design goes back to the starting one." [Start over] [Keep my design]) and resets the design.
- **Assumptions:** a "How the numbers work" disclosure lists every part's capacity and time per request with its source, and how p99 is worked out.
- **Phones:** the canvas keeps a readable size and scrolls sideways (never below 0.7 scale); the palette becomes a row of buttons above it; the panel and results follow below.
- **Storage blocked:** "Your design won't be kept in this browser." The Lab still works.

## Rules

### Parts and links

| Part | Kind | Machines | May send to |
|---|---|---|---|
| Users | users | none (the traffic) | one of: Load balancer, App server |
| Load balancer | lb | 1–4 | App server |
| App server | app | 1–20 | Cache, Database |
| Cache | cache | 1–8 | Database |
| Database | db | 1–6 | nothing |

- At most one box of each kind; Users is always there.
- Users send to one place: turning on one of its links turns the other off.
- How requests travel:
  - Users → Load balancer → App servers: the balancer spreads requests evenly over every app machine.
  - Users → App servers with no balancer: every request lands on one machine, whatever the count ("Without a load balancer, every request lands on one app server; the other 4 sit idle").
  - Reads: through the Cache if App server → Cache is on. The cache answers the challenge's hit rate; misses go to the Database through Cache → Database if on, otherwise App server → Database (cache-aside, as in the Caching lesson). Without a cache, every read goes to the Database.
  - Writes: App server → Database if on, otherwise through Cache → Database, and then they add to the cache's load too.
  - Database machines: with one, it takes everything. With more, one primary takes every write and the others are read replicas that share the reads evenly (Replication lesson).
- Every machine counts toward "machines", connected or not. Users don't.

### Messages when a design can't run

In this order, the first that applies:
1. Users have no link: "Users need a way in: connect them to a load balancer or an app server."
2. Users → Load balancer, and the balancer has no link to App servers (or there are none): "The load balancer has nowhere to send requests: connect it to app servers."
3. No App server on the path: "Requests need app servers to run your code."
4. Writes can't reach a Database: "Writes need a database: connect app servers, or the cache, to a database." (Once writes can reach one, so can cache misses, by the same links.)

### The model

Each machine is a queue with workers, as in the Queueing lesson (M/M/c: random arrivals, random work times averaging the figure below, Erlang C for the chance of waiting).

| Part | Workers per machine | Average work | Capacity per machine | Source |
|---|---|---|---|---|
| Load balancer | 16 | 0.32 ms | 50,000 a second | Components: under 1 ms added. Capacity and workers assumed for the Lab. |
| App server | 8 (cores) | 5 ms | 1,600 a second | Scaling lesson: 200 a second per core, 8-core machines. |
| Cache | 50 | 0.5 ms | 100,000 a second | Components: about 0.5 ms from memory. Capacity and workers assumed for the Lab. |
| Database | 10 | 2 ms | 5,000 a second | Replication lesson: 5,000 a second per machine. Components: simple indexed read 1–10 ms. Workers assumed for the Lab. |

- **Busy** for a part = requests per machine ÷ capacity per machine. Without a load balancer, app servers count as one machine for this, and the box says how many sit idle. For a database with replicas, the primary and the replicas are worked out separately and the box shows both.
- **Served:** a part at 100% busy or more gets through only capacity ÷ load of what reaches it; the rest are turned away, and parts after it see only what got through. "Serve every request" passes only when nothing is turned away.
- **p99:** only when nothing is overloaded. 20,000 requests are sampled through the design (reads and writes in the challenge's mix, cache hits at its hit rate), each part's time drawn from its queue, and the 99th percentile taken, to the nearest millisecond. A request's time is the sum of the parts it passes: the balancer if it's on the path, an app server, the cache for reads through it (and writes through it), and the database for misses, reads without a cache, and writes. "Under 50 ms" passes below 50. A fixed seed means the same design always shows the same p99. When something is overloaded, p99 "climbs without end".
- **Machines:** the sum of every part's machines.

## The first challenge: "Recipe site: dinner rush" (`recipe-rush`)

- **Brief:** "Every evening at 7, 6,000 people a second open recipes and 300 a second save one or post a review. Most of them open the same few hundred popular recipes, so a cache would answer 90% of reads. Today the site runs on one app server and one database, and dinner time takes it down. Make it hold."
- **Traffic:** 6,000 reads and 300 writes a second; cache hit rate 90%.
- **Goals:** serve every request (6,300 a second) · p99 under 50 ms · at most 8 machines.
- **Starting design:** Users → App server ×1 → Database ×1.
- **Reference design** (the Caching lesson's diagram): Users → Load balancer ×1 → App server ×5 → Cache ×1 and Database ×1, with App server → Database for misses and writes. About 26 ms p99 on 8 machines; app servers 79% busy.
- **Lessons:** Load balancing, Scaling, Caching, Replication, Queueing.
- **What other designs get** (checked by tests):
  - the starting design: overloaded (app server 394%; the database sees only the 1,600 a second the app server gets through);
  - balancer and 4 app servers, no cache: database overloaded (126%);
  - balancer, 4 app servers and a cache: everything served, but app servers 98% busy and p99 far over 50 ms;
  - balancer, 5 app servers, no cache, 3 database machines: passes on speed, but 9 machines;
  - 5 app servers and a cache with no balancer: one app server overloaded.

## Data and saving

- A challenge: id, title, one line, brief, traffic (reads, writes, hit rate), goals (p99 limit in ms, machine limit), starting design, reference design, lesson links. Checked by a schema and a content test.
- A design: parts (id, kind, machines, x, y) and links (from, to), in world units on a 900 × 420 canvas.
- Saved per challenge in the store's preferences under `lab:<id>`: the design, whether it has passed, and whether it has been changed or run. Saved on every change.

## Constraints

- Next.js 16 static pages, as the rest of the site; no new dependencies.
- The site's colours, icons and node look (the stage's tiles and wire curves).
- Plain, short copy in the site's voice. Every number shown comes from the model.
- Works at 390 px wide and from the keyboard alone; focus is visible; the results are announced (a status region).
- Home's index stays under 16 KB gzipped; the Lab's code loads only on Lab pages.

## Later PRs

- **PR 2:** seven more challenges, one for each System Design module, with the parts they need (likely a CDN, a queue with workers, and shards), each checked the same way.
- **PR 3:** free building on the same canvas, and sharing a design as a link.

## Left to the builder

- File layout, component split and the exact visual styling, within the site's look.
- Default positions for each kind of part, and the dot speed and rate.
- The seeded random generator, as long as the same design always gives the same numbers.
