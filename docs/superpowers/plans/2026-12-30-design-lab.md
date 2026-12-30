# Design Lab, PR 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Design Lab section: a `/lab` page, a challenge page with a canvas, a load model, marking, saving, and the first challenge (Recipe site: dinner rush).

**Architecture:** The rules and the load model are pure TypeScript in `content/lab` (served to the app through a new `@tintelix/content/lab` entry so Lab pages don't pull in every lesson). Zod schemas for designs and challenges live in `@tintelix/schema`. The UI is React in `apps/web/ui/lab`: a pure design-editing module, a canvas of HTML boxes over SVG wires (the stage's icons, tiles and `makeWire` curves), a part panel, a palette, results and a dots animation. Designs are saved through the store's prefs.

**Tech Stack:** Next.js 16, React 19, TypeScript, zod, Vitest (jsdom, fake-indexeddb), Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-30-design-lab-design.md`

## Global Constraints

- No new dependencies.
- Copy is the spec's, word for word, wherever the spec gives it.
- Every number shown comes from `evaluate()` or the part table; assumptions are labelled in "How the numbers work".
- Works at 390 px wide (page never wider than the viewport) and from the keyboard alone.
- Home's index stays under 16 KB gzipped (the existing test in `apps/web/ui/practice/data.test.ts`); Lab code imports `@tintelix/content/lab`, never `@tintelix/content`.
- Commits unsigned (`git -c commit.gpgsign=false commit`); never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`; don't run prettier.

## Review Focus

1. **Edits during the dots animation** (removing a part while dots run): no crash; the dots stop and the results clear. Test in Task 5.
2. **A saved design that no longer fits** (missing fields, an unknown kind, a link to a missing part, machines out of range): the page falls back to the starting design and keeps the pass. Test in Task 5.
3. **A drag that ends on the same box, on empty canvas or off the canvas:** no link is made and nothing is left half-done. Test in Task 4.
4. **A phone at 390 px:** the page stays 390 wide while the canvas scrolls sideways, and dragging a box doesn't scroll the page. Smoke check in Task 7.
5. **Users with both links turned on in an old save, or two balancers' worth of links:** the radio rule holds after loading (only the last link kept). Test in Task 3 (`normalise`).

---

### Task 1: Schemas, part table, link rules and the load model

**Files:**
- Create: `packages/schema/src/lab.ts`, `packages/schema/src/lab.test.ts`
- Modify: `packages/schema/src/index.ts` (export the lab schemas and types)
- Create: `content/lab/parts.ts`, `content/lab/model.ts`, `content/lab/model.test.ts`

**Interfaces:**
- Produces (schema):
  - `LabPartKind = z.enum(["users","lb","app","cache","db"])`
  - `LabPart = { id: string; kind: LabPartKind; machines: int ≥ 0; x: number; y: number }` (users has machines 0)
  - `LabLink = { from: string; to: string }`
  - `LabDesign = { parts: LabPart[]; links: LabLink[] }`
  - `LabChallenge = { id: slug; title; oneLine; brief: string[]; traffic: { reads: >0; writes: ≥0; hitRate: 0..1 }; goals: { p99Ms: >0; machines: int >0 }; start: LabDesign; reference: LabDesign; lessons: { subject: string; slug: string }[] }`
- Produces (`content/lab/parts.ts`):
  - `PARTS: Record<PartKind, { name: string; plural: string; component: string; workers: number; workMs: number; capacity: number; maxMachines: number; sendsTo: PartKind[]; source: string; assumed: boolean }>` with the spec's table (capacity = workers × 1000 ÷ workMs; users: workers 0, maxMachines 0, sendsTo ["lb","app"]).
  - `WORLD = { w: 900, h: 420 }`, `BOX = { w: 170, h: 72 }`, `SLOTS: Record<PartKind, { x: number; y: number }>` = users (24, 174), lb (230, 174), app (436, 174), cache (680, 70), db (680, 278).
  - `linkProblem(design: LabDesign, from: string, to: string): string | null` — null when allowed; otherwise the reason, e.g. `"A cache can't send to a load balancer."`, `"A part can't send to itself."`.
- Produces (`content/lab/model.ts`):
  - `type ClassKind = "hit" | "miss" | "read" | "write"`
  - `interface PartLoad { id: string; kind: PartKind; onPath: boolean; busy: number; idle: number; primary?: number; replicas?: number }` (busy as a fraction; for a db with replicas `busy` is the larger of `primary` and `replicas`)
  - `interface FlowClass { kind: ClassKind; perSec: number; route: string[]; servedPerSec: number; failedAt: string | null }`
  - `type LabResult = { ok: false; problem: string } | { ok: true; offered: number; served: number; p99: number | null; machines: number; parts: Record<string, PartLoad>; busiest: { id: string; busy: number; which?: "primary" | "replicas" }; overloaded: string[]; classes: FlowClass[] }`
  - `evaluate(design: LabDesign, traffic: Traffic, opts?: { samples?: number; seed?: number }): LabResult` (defaults 20,000 and 7)
  - `interface GoalCheck { id: "served" | "p99" | "machines"; met: boolean }` and `checkGoals(result: LabResult, goals: LabChallenge["goals"]): GoalCheck[]` (empty when `ok` is false)
  - `erlangC(c: number, a: number): number` and `sampleMs(workers: number, workMs: number, perSec: number, rand: () => number): number`

- [ ] **Step 1: Write the failing tests** in `packages/schema/src/lab.test.ts`:
  - `accepts the recipe design shape and rejects an unknown kind or negative machines`.
  And in `content/lab/model.test.ts` (designs built with a local `d(...)` helper):
  - `gives each part the spec's capacity` — `PARTS.app.capacity === 1600`, `lb 50000`, `cache 100000`, `db 5000`.
  - `allows only the spec's links` — `linkProblem` null for users→lb, users→app, lb→app, app→cache, app→db, cache→db; a reason for cache→lb, db→app, app→users, app→app.
  - `says why a design can't run, in the spec's order` — each of the four messages, word for word.
  - `spreads requests over every app machine behind a balancer, and onto one without` — 5 apps behind lb at 6,300/s: `busy ≈ 0.7875`; 5 apps direct: `busy ≈ 3.9375`, `idle 4`.
  - `sends cache misses and writes to the database` — with cache at 90%: db busy `(600 + 300)/5000`; cache busy `6000/100000`.
  - `splits a database into a primary for writes and replicas for reads` — db ×3, no cache: `primary 300/5000`, `replicas 3000/5000`.
  - `adds writes to the cache's load when they reach the database through it` — app→cache, cache→db only: cache busy `6300/100000`.
  - `turns away what an overloaded part can't take, and later parts see only what got through` — starting design: app busy 3.9375, served = 1600 total, db sees only what the app passed (busy < 1.26 when computed from served flow), `p99 === null`, `overloaded` contains the app.
  - `samples a one-worker part's time with the M/M/1 p99` — 50,000 draws of the exported `sampleMs(workers, workMs, perSec, rand)` with one worker: their 99th percentile is within 3% of `ln(100)/(μ−λ)`.
  - `gives the same p99 for the same design every time, and a higher one when busier` — two runs equal; 4 apps + cache p99 > 5 apps + cache p99.
  - `counts every machine, connected or not, and never Users` — an unlinked cache ×2 adds 2 and has `onPath: false`.
  - `marks the goals` — `checkGoals` on the reference-like design gives three met; p99 equal to the limit is not met.
- [ ] **Step 2: Run them and watch them fail.** Run: `timeout 300 pnpm vitest run packages/schema/src/lab.test.ts content/lab/model.test.ts`. Expected: FAIL, modules missing.
- [ ] **Step 3: Write `packages/schema/src/lab.ts`, `content/lab/parts.ts` and `content/lab/model.ts`.** The model walks the fixed pipeline (users → lb? → app → cache? → db) from the links, builds the four flow classes with their routes, computes per-part load from flow that got through (in route order), and samples p99 only when nothing is overloaded: each sampled request picks its class by share, then adds each part's time drawn as exponential work (mean `workMs`) plus, with probability `erlangC`, an exponential wait with rate `c·μ − λ`. A small mulberry32 seeded generator lives in `model.ts`.
- [ ] **Step 4: Run the tests and watch them pass.** Same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(lab): the part table, link rules and load model`.

### Task 2: The first challenge and its checks

**Files:**
- Create: `content/lab/challenges.ts`, `content/lab/index.ts`, `content/lab/lab.content.test.ts`
- Modify: `content/package.json` (add `"./lab": "./lab/index.ts"`)

**Interfaces:**
- Consumes: Task 1's schemas, `PARTS`, `SLOTS`, `evaluate`, `checkGoals`.
- Produces: `recipeRush: LabChallenge`; `labChallenges: LabChallenge[]`; `getLabChallenge(id: string): LabChallenge | undefined`; `content/lab/index.ts` re-exports these and everything from `parts.ts` and `model.ts`.

- [ ] **Step 1: Write the failing tests** in `content/lab/lab.content.test.ts`:
  - `every challenge passes its schema, with unique ids and part ids`.
  - `every challenge's starting design fails and its reference passes every goal` (all challenges).
  - `the recipe reference gets about 26 ms on 8 machines with app servers about 79% busy` — `p99` between 20 and 32, `machines === 8`, app busy within 0.787–0.788.
  - `the recipe challenge's other designs get what the spec says` — the five designs from the spec: starting (overloaded: app and db; app 3.94); lb + 4 apps (db overloaded, 1.26); lb + 4 apps + cache (served all, app 0.984, p99 > 50); lb + 5 apps + db ×3 (p99 < 50, machines 9, machines goal unmet); 5 apps + cache, no lb (app overloaded).
  - `links each challenge to lessons that exist` — every `{subject, slug}` resolves through `getLesson` from `content/index.ts`.
  - `uses only parts with a Components page` — every `PARTS[kind].component` is in `components`.
  - `keeps every part on the canvas` — every part in start and reference lies inside `WORLD` with `BOX`.
- [ ] **Step 2: Run them and watch them fail.** Run: `timeout 300 pnpm vitest run content/lab`. Expected: FAIL, `challenges` missing.
- [ ] **Step 3: Write `challenges.ts`** with the spec's brief (as paragraphs), traffic `{ reads: 6000, writes: 300, hitRate: 0.9 }`, goals `{ p99Ms: 50, machines: 8 }`, start and reference designs at `SLOTS`, lessons load-balancing, scaling, caching, replication, queueing; `index.ts`; the package export.
- [ ] **Step 4: Run the tests and watch them pass.** Same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(lab): the recipe site challenge`.

### Task 3: Editing a design (pure)

**Files:**
- Create: `apps/web/ui/lab/design.ts`, `apps/web/ui/lab/design.test.ts`

**Interfaces:**
- Consumes: `PARTS`, `SLOTS`, `WORLD`, `BOX`, `linkProblem`, `LabDesign`, `LabPartKind`.
- Produces:
  - `addPart(d: LabDesign, kind: PartKind, at?: { x: number; y: number }): LabDesign` (id = kind; no-op if the kind is there or is users; position clamped inside the world)
  - `movePart(d, id, x, y): LabDesign` (clamped)
  - `setMachines(d, id, n): LabDesign` (clamped 1..maxMachines; users unchanged)
  - `toggleLink(d, from, to): LabDesign` (adds when allowed, removes when present; turning on one of Users' links removes the other)
  - `removePart(d, id): LabDesign` (and its links; users can't be removed)
  - `hasKind(d, kind): boolean`; `sameDesign(a, b): boolean` (ignores positions)
  - `normalise(raw: unknown, fallback: LabDesign): LabDesign` (valid per schema, one box per kind, Users present, links only between present parts and allowed, Users radio keeps the last link, machines clamped; anything else → fallback)

- [ ] **Step 1: Write the failing tests** in `design.test.ts`:
  - `adds a part at its slot, once per kind, and never a second Users`.
  - `adds a part where it's dropped, kept inside the canvas`.
  - `moves a part, kept inside the canvas`.
  - `clamps machines to 1..max for each kind`.
  - `toggles a link the rules allow and ignores one they don't`.
  - `keeps Users to one link: turning on the other turns the first off`.
  - `removes a part with its links, but never Users`.
  - `treats designs that differ only in position as the same`.
  - `normalises a saved design: keeps a good one, repairs Users' two links and out-of-range machines, drops links to missing parts, and falls back on anything unreadable` (Review Focus 5).
- [ ] **Step 2: Run them and watch them fail.** Run: `timeout 300 pnpm vitest run apps/web/ui/lab/design.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `design.ts`.**
- [ ] **Step 4: Run the tests and watch them pass.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(lab): editing a design`.

### Task 4: The canvas, the palette and the part panel

**Files:**
- Modify: `packages/stage/package.json` (export `"./geometry": "./src/geometry.ts"`)
- Create: `apps/web/ui/lab/LabCanvas.tsx`, `apps/web/ui/lab/Palette.tsx`, `apps/web/ui/lab/PartPanel.tsx`, `apps/web/ui/lab/lab.css`, `apps/web/ui/lab/LabCanvas.test.tsx`

**Interfaces:**
- Consumes: Task 3's functions; `makeWire` from `@tintelix/stage/geometry`; `Icon`; `PARTS`.
- Produces:
  - `LabCanvas({ design, selected, onSelect, onChange, onProblem, loads?, dots?, readOnly?, label }: …)` — boxes are `<button class="lab-box k-<kind>" data-part=<id>>` positioned in a `900 × 420` world; wires an SVG `<path class="lab-wire" data-link="from>to">`; each editable box has a `<span class="lab-handle">` on its right edge. Pointer: drag a box to move (`movePart`); drag from a handle to a box to connect (`toggleLink` when not linked; `onProblem(reason)` when `linkProblem` refuses). Keys on a selected box: arrows move 10 units. `loads` (from a result) shows "79% busy" or "overloaded" on each box with class `busy-ok | busy-warn | busy-high | busy-over`, "Not on the path: it costs machines and does nothing" for parts off the path, and "4 idle" when app servers have no balancer. Scale: fits the container width, never below 0.7; below that the canvas scrolls sideways.
  - `Palette({ design, onAdd })` — one button per kind except users: "Load balancer", "App server", "Cache", "Database", each with "About N a second per machine"; disabled with "On the canvas" when present; pointer-drag onto the canvas adds at the drop point (through `onAdd(kind, at?)`).
  - `PartPanel({ design, part, onChange })` — heading with the part's name; the Components one-liner and capacity; "About this part" → `/components#<component>`; for non-users a "Machines" stepper (buttons named "Fewer <plural>" / "More <plural>", value shown, db line "1 primary for writes, 2 read replicas"); "Sends requests to" toggle buttons (`aria-pressed`) for each allowed kind present; "Remove" (not for users).

- [ ] **Step 1: Write the failing tests** in `LabCanvas.test.tsx` (a small `Harness` holding design state):
  - `draws a box for every part and a wire for every link`.
  - `adds a part from the palette, and says when it's already on the canvas`.
  - `selects a box with a click or Enter, and the panel shows that part`.
  - `steps machines within the part's limits, with the database's primary and replicas spelled out`.
  - `offers only allowed links to parts on the canvas, and toggles them`.
  - `removes a part with its wires, and offers no Remove for Users`.
  - `moves the selected box with the arrow keys`.
  - `connects by dragging from a handle to another box` (pointer events with `elementFromPoint` stubbed).
  - `explains a refused link at the end of a drag` (cache handle → load balancer: "A cache can't send to a load balancer.").
  - `makes no link when a drag ends on the same box, on empty canvas or off the canvas` (Review Focus 3).
  - `shows how busy each box is from a result, and which parts are off the path`.
- [ ] **Step 2: Run them and watch them fail.** Run: `timeout 300 pnpm vitest run apps/web/ui/lab/LabCanvas.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** the three components and `lab.css` (boxes reuse the stage's `.tx-tile.k-<kind>` tiles; selected box outlined in `--primary`; busy colours from the theme; focus visible).
- [ ] **Step 4: Run the tests and watch them pass.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(lab): the canvas, palette and part panel`.

### Task 5: Running, results, dots, passing and saving

**Files:**
- Create: `apps/web/ui/lab/ChallengeView.tsx`, `apps/web/ui/lab/Results.tsx`, `apps/web/ui/lab/dots.ts`, `apps/web/ui/lab/saved.ts`, `apps/web/ui/lab/ChallengeView.test.tsx`, `apps/web/ui/lab/dots.test.ts`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces:
  - `saved.ts`: `labKey(id) = "lab:" + id`; `interface LabSave { design: LabDesign; passed: boolean; touched: boolean }`; `loadSave(store, challenge): Promise<LabSave>` (normalises; a bad save gives the start design and keeps `passed`); `writeSave(store, id, save): Promise<void>`; `labStatus(save): "Not started" | "In progress" | "Passed ✓"`.
  - `dots.ts`: `dotRoutes(design: LabDesign, result: LabResult): { kind: ClassKind | "fail"; weight: number; links: string[]; stopAt: string | null }[]` (links as `"from>to"`; a class failed at a part stops there and turns red); `useDots(...)` hook running for 5 s with `requestAnimationFrame`, off under reduced motion.
  - `ChallengeView({ challenge, store?, reducedMotion? })` — brief, goals, palette, canvas, panel, "Run load", "Start over" with the inline confirm, results (`role="status"`), "How the numbers work" (`<details>`), the passed panel with the reference drawn read-only (`LabCanvas readOnly`), lesson links and "Back to Design Lab"; "Your design won't be kept in this browser." when the store isn't available.
  - `Results({ challenge, result })` — the goal lines (`✓`/`✗`, "Serves 6,300 of 6,300 a second", "p99: 26 ms" or "p99: climbs without end", "8 machines"), the busiest or overloaded line, the near-full line, or the can't-run message.

- [ ] **Step 1: Write the failing tests:**
  - `dots.test.ts`: `routes reads through the cache and writes to the database, weighted by the model's shares`; `stops a class at the overloaded part and marks it as failing`.
  - `ChallengeView.test.tsx` (store from `openStore(new IDBFactory())`):
    - `shows the brief, the goals and the starting design`.
    - `running the starting design reports the overload, word for word`.
    - `says why a design can't run instead of showing results`.
    - `building the reference through the panel and running it passes, and shows the lesson's design with its lessons`.
    - `clears the results when the design changes after a run`.
    - `clears the results and stops the dots when a part is removed during the run` (Review Focus 1; dots on with a stubbed `requestAnimationFrame`).
    - `keeps the design and the pass across a reload of the page`.
    - `falls back to the starting design when the saved one no longer fits, keeping the pass` (Review Focus 2).
    - `starts over only after the inline confirm, and keeps the pass`.
    - `says the design won't be kept when storage is blocked` (`openStore(null)`).
    - `shows no dots with reduced motion`.
- [ ] **Step 2: Run them and watch them fail.** Run: `timeout 300 pnpm vitest run apps/web/ui/lab`. Expected: FAIL.
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4: Run the tests and watch them pass.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(lab): running, results, passing and saving`.

### Task 6: The pages and the top bar

**Files:**
- Create: `apps/web/app/lab/page.tsx`, `apps/web/app/lab/[id]/page.tsx`, `apps/web/ui/lab/LabIndex.tsx`, `apps/web/ui/lab/LabIndex.test.tsx`
- Modify: `apps/web/ui/TopBar.tsx`, `apps/web/ui/TopBar.test.tsx`

**Interfaces:**
- Consumes: `labChallenges`, `getLabChallenge`, `loadSave`, `labStatus`, `ChallengeView`.
- Produces: `/lab` (metadata title "Design Lab"; heading, lead and the "More challenges" line from the spec; `LabIndex` cards linking to `/lab/<id>` with status) and `/lab/<id>` (`generateStaticParams` from `labChallenges`, `dynamicParams = false`, `notFound()` for an unknown id, metadata title = challenge title, imports `lab.css`). TopBar: Design Lab → `/lab`, current on `/lab` and below; Learn's match excludes `/lab`.

- [ ] **Step 1: Write the failing tests:**
  - `TopBar.test.tsx`: `opens Design Lab, which is current on the Lab pages and Learn isn't`.
  - `LabIndex.test.tsx`: `lists every challenge with its status from this browser` (a saved pass shows "Passed ✓", a touched design "In progress", nothing "Not started").
- [ ] **Step 2: Run them and watch them fail.** Run: `timeout 300 pnpm vitest run apps/web/ui/TopBar.test.tsx apps/web/ui/lab/LabIndex.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** the pages, `LabIndex` and the TopBar change.
- [ ] **Step 4: Run the tests and watch them pass.** Expected: PASS. Then `pnpm typecheck` and `pnpm -w run lint`: exit 0.
- [ ] **Step 5: Commit** `feat(lab): the Design Lab pages and tab`.

### Task 7: Browser smoke flows

**Files:**
- Modify: `apps/web/e2e/lesson_smoke.py` (add `lab_flow` and `lab_phone`, and list them in `main()` after `dsa_guided_card_phone,`)

- [ ] **Step 1: Write `lab_flow`:** from `/`, click the "Design Lab" tab; open "Recipe site: dinner rush"; "Run load" on the starting design shows "Overloaded: App server, 394% busy."; add a load balancer, a cache, connect Users → Load balancer by dragging from the Users handle to the balancer box, and the rest through the panel (balancer → app servers, app servers → cache, 5 machines); "Run load" shows "Passed ✓" and the lesson's design; reload: the design is still there and the pass is kept; back on `/lab` the card says "Passed ✓".
- [ ] **Step 2: Write `lab_phone`:** at 390 × 844, open the challenge; `document.documentElement.scrollWidth` stays 390 before and after scrolling the canvas sideways and after dragging a box (Review Focus 4); add parts with the palette buttons and use the panel; "Run load" shows the results.
- [ ] **Step 3: Run them** on a fresh build: `(cd apps/web && timeout 590 pnpm build)`, start the server, then `timeout 580 python3 /tmp/smk/run.py http://localhost:3123 lab_flow lab_phone`. Expected: both ok.
- [ ] **Step 4: Commit** `test(e2e): Design Lab on desktop and phone`.

## Final checks

- `timeout 590 pnpm vitest run` — all pass.
- `pnpm -w run lint` and `pnpm typecheck` — exit 0.
- `(cd apps/web && timeout 590 pnpm build)` — exit 0; `(cd apps/web && python3 /tmp/x/light.py)` — clean.
- Smoke on the dev server: `lab_flow lab_phone practice_flow home_start_here lesson_flow` — ok.
- Phone screenshots of the challenge page (start, a selected part, results, passed) checked by eye.
