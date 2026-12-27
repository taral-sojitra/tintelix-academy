# Practice PR 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the Practice section on this device: the store upgrade, the practice engine (FSRS, marking, mastery), the question bank's schema and first 12 questions, cards from SQL/API/Linux predictions, the `/practice` page with review sessions, and Home's Due today card.

**Architecture:**
- `@tintelix/store` gains `attempts` and `cards` stores (database version 2) and `available()`.
- A new `@tintelix/practice` package wraps `ts-fsrs` v5 with the marking, scheduling, due and mastery rules.
- Questions are Zod-checked TypeScript content.
- The web app records lesson predictions and adds a client-only `/practice` page that reads the store.

**Tech Stack:** TypeScript, Zod, idb + fake-indexeddb, ts-fsrs ^5, Next.js 16, React 19, Vitest (jsdom), Testing Library, Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-27-practice-design.md`

## Global Constraints

- Device-only: no server, no sign-in. Storage can be missing or blocked: reads return empty values, writes do nothing, and pages still render.
- The attempt shape is kept for later syncing: `questionId, source (practice | task | predict), answer, correct, ms, at, synced`.
- Card ids:
  - `q:<question id>` for bank questions;
  - `learn:<lesson id>/<step id>` for prediction cards.
- Marking:
  - choice and trade-off: the right option;
  - number: `|given − answer| ≤ 0.25 × |answer|`;
  - order: the exact order.
- Scheduling:
  - wrong → Again, right → Good;
  - FSRS short-term learning steps off, so a card never comes back the same day;
  - a session's list is fixed when it starts.
- Due today: due before the next local midnight.
- New cards: up to 10 a day, from bank questions on reached steps (step index ≤ the lesson's furthest step).
- Mastery:
  - accuracy over reviews, weighted by recency (half-life 14 days) and by level (1, 2 or 3), shown as a whole percent;
  - weakest topic = lowest among topics with at least 3 answers.
- A lesson prediction's first answer creates its card; later lesson answers add an attempt only.
- Copy: plain English, no em dashes. CSS uses a `px-` prefix and no `!important`.
- Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`.

## Review Focus

1. **Blocked or missing storage:** `/practice` still renders, says answers won't be kept, and Home shows no Due today card. Test in Task 5.
2. **A question whose lesson step is renamed or removed** fails the content check, rather than shipping a card with a dead link. Test in Task 3.
3. **The clock around midnight:** a card due at 23:59 today counts as due; one due at 00:30 tomorrow does not. Test in Task 2.
4. **Number answers typed as "1,000", "1e6", " 42 ", "" or "abc"** are parsed or marked wrong, never thrown. Test in Task 2.
5. **Upgrading a database that already has version 1 progress and prefs** keeps them. Test in Task 1.

---

### Task 1: Store version 2

**Files:**
- Modify: `packages/store/src/index.ts`
- Test: `packages/store/src/store.test.ts`

**Interfaces:**
- Produces (exported from `@tintelix/store`):
  - `type AttemptSource = "practice" | "task" | "predict"`
  - `interface Attempt { questionId: string; source: AttemptSource; answer: unknown; correct: boolean; ms: number; at: string; synced: boolean }`
  - `interface CardState { questionId: string; lessonId: string; subject: string; topic: string; level: number; due: string; stability: number; difficulty: number; elapsedDays: number; scheduledDays: number; reps: number; lapses: number; state: number; lastReview: string | null }`
  - `Store` gains:
    - `available(): Promise<boolean>`
    - `addAttempt(a: Attempt): Promise<void>`
    - `allAttempts(): Promise<Attempt[]>`
    - `getCard(id: string): Promise<CardState | null>`
    - `putCard(c: CardState): Promise<void>`
    - `allCards(): Promise<CardState[]>`

- [ ] **Step 1: Write the failing tests** in `store.test.ts`:
  - `it("upgrades a version 1 database and keeps its progress and prefs")`: open version 1 by hand with fake-indexeddb, save a progress row and a pref, open the store, then expect `getProgress` and `getPref` to return them and `allCards()` to equal `[]`.
  - `it("keeps attempts in order and cards by id")`: add two attempts and expect `allAttempts()` in insertion order. Put a card twice with a new `due` and expect `getCard` to return the second.
  - `it("says whether it can keep data")`: expect `openStore(null).available()` to resolve false and a fake-indexeddb store true.
  - `it("with no storage, the new reads are empty and writes do nothing")`: on `openStore(null)`, expect `allAttempts()` and `allCards()` to give `[]` and `getCard("x")` to give `null`.
- [ ] **Step 2: Run them and watch them fail.**
  Run `pnpm vitest run packages/store`. Expected: FAIL (`available` is not a function, among others).
- [ ] **Step 3: Implement.**
  - Set `DB_VERSION = 2`. `onupgradeneeded` creates `attempts` (`autoIncrement: true`, index `questionId`) and `cards` (`keyPath: "questionId"`) when they're missing, and leaves the existing stores alone.
  - `available()` is true when the database opened.
- [ ] **Step 4: Run the tests and watch them pass.**
  Run `pnpm vitest run packages/store`. Expected: PASS.
- [ ] **Step 5: Commit**
  `feat(store): attempts and cards for Practice, and available()`

### Task 2: `@tintelix/practice`

**Files:**
- Create:
  - `packages/practice/package.json`: name `@tintelix/practice`; dependencies `ts-fsrs` `^5.4.2`, `@tintelix/schema` and `@tintelix/store` as `workspace:*`.
  - `packages/practice/src/index.ts`
  - `packages/practice/src/practice.test.ts`
- Modify:
  - `packages/schema/src/practice.ts` (created here; Task 3 adds the checks)
  - `packages/schema/src/index.ts`
  - `apps/web/package.json` (add `@tintelix/practice`)

**Interfaces:**
- Consumes: `Attempt` and `CardState` (Task 1).
- Produces:
  - from `@tintelix/schema`:
    - `Question`: a Zod discriminated union on `type`. Every question has the base fields `id`, `lesson`, `step`, `level: 1 | 2 | 3` and `prompt`. Per type:
      - `choice`: `options: string[]` (2–5), `answer: number`, `why: string`;
      - `tradeoff`: `options: { text: string; why: string }[]` (2–4), `answer: number`;
      - `number`: `answer: number`, `unit?: string`, `why: string`;
      - `order`: `items: string[]` (3–8, in the right order), `why: string`.
    - `type Answer = number | string | string[]`: an option index, typed text, or an order.
  - from `@tintelix/practice`:
    - `parseNumber(text: string): number | null`: commas and spaces are allowed, as is `1e6`; empty or non-numeric gives null.
    - `mark(q: Question, answer: Answer): boolean`
    - `schedule(prev: CardState | null, meta: Pick<CardState, "questionId" | "lessonId" | "subject" | "topic" | "level">, correct: boolean, now: Date): CardState`
    - `dueToday(cards: CardState[], now: Date): CardState[]`: due before the next local midnight, earliest first.
    - `nextDue(cards: CardState[], now: Date): Date | null`
    - `pickNew(questions: Question[], seen: ReadonlySet<string>, reached: (q: Question) => boolean, introducedToday: number, limit?: number): Question[]`: default limit 10, in the given order.
    - `mastery(attempts: Attempt[], cards: CardState[], now: Date): { topics: TopicMastery[]; subjects: SubjectMastery[] }`
      - `TopicMastery = { subject: string; topic: string; lessonId: string; pct: number; answers: number }`
      - `SubjectMastery = { subject: string; pct: number; answers: number }`
    - `weakest(topics: TopicMastery[]): TopicMastery | null`

- [ ] **Step 1: Write the failing tests** in `practice.test.ts`:
  - `it("marks each type")`:
    - `choice` and `tradeoff` are right only at `answer`;
    - for a number with answer 400, `"300"` and `"500"` are right, and `"299"`, `"501"`, `""` and `"abc"` are wrong;
    - `order` is right only in the exact order.
  - `it("parses numbers people type")`:
    - `parseNumber("1,000")` gives 1000; `parseNumber(" 42 ")` gives 42; `parseNumber("1e6")` gives 1e6;
    - `parseNumber("")` and `parseNumber("abc")` give null.
  - `it("never brings a card back the same day")`:
    - schedule a new card at `2026-12-27T10:00` local time, right and wrong;
    - both `due` dates are on or after `2026-12-28T00:00` local;
    - wrong is due no later than right.
  - `it("counts a card as due until local midnight")`:
    - `now` is `2026-12-27T10:00` local;
    - cards due at `2026-12-27T23:59` and at `2026-12-26T08:00` are due;
    - a card due at `2026-12-28T00:30` is not.
  - `it("picks at most the day's new questions, in order")`:
    - 15 unseen questions, all reached, with `introducedToday` 4, give the first 6;
    - questions already seen or not reached are skipped.
  - `it("weights mastery by recency and level")`:
    - one right answer now and one wrong answer 14 days ago, both level 1, give 67% (weights 1 and 0.5);
    - the same two with the wrong one at level 2 give 50%;
    - the subject percentage is the answer-weighted mean of its topics.
  - `it("counts reviews only: Practice answers and a prediction's first lesson answer")` (a second predict attempt on the same card leaves mastery unchanged); `it("names the weakest topic among those with 3 answers or more")`.
- [ ] **Step 2: Run them and watch them fail.**
  Run `pnpm install && pnpm vitest run packages/practice`. Expected: FAIL (the module isn't found).
- [ ] **Step 3: Implement** in `packages/practice/src/index.ts`, with `Question` and `Answer` in `packages/schema/src/practice.ts`.
  - Use ts-fsrs `fsrs(generatorParameters({ enable_short_term: false }))`.
  - Rate `Rating.Again` for wrong and `Rating.Good` for right.
  - Map the `Card` fields to and from `CardState`, with dates as ISO strings.
  - Mastery weight is `level × 0.5^(ageDays / 14)`. Reviews only count: every `practice` attempt, plus the first `predict` attempt of each `questionId` that has a card (later lesson re-answers don't count). The percentage is `round(100 × Σw·correct / Σw)`.
- [ ] **Step 4: Run the tests and watch them pass.**
  Run `pnpm vitest run packages/practice packages/schema`. Expected: PASS.
- [ ] **Step 5: Commit**
  `feat(practice): FSRS scheduling, marking and mastery on the device`

### Task 3: The question bank's checks and first content

**Files:**
- Modify:
  - `packages/schema/src/practice.ts`
  - `packages/schema/src/check.test.ts` (or a new `practice.test.ts`)
  - `content/index.ts`
- Create:
  - `content/practice/system-design/latency-percentiles.ts`
  - `content/practice/system-design/queueing.ts`
  - `content/practice/system-design/availability.ts`
  - `content/practice/system-design/estimation.ts`
  - `content/practice/learn.ts`
  - `content/practice/index.ts`
  - `content/practice/practice.content.test.ts`

**Interfaces:**
- Consumes: `Question` (Task 2).
- Produces:
  - `checkQuestions(questions: Question[], steps: ReadonlyMap<string, readonly string[]>): string[]`, exported from `@tintelix/schema`. `steps` maps a lesson id to its step ids, in order.
  - `practiceQuestions: Question[]`, exported from `@tintelix/content`.
  - `learnCards: string[]`, exported from `@tintelix/content`. Each entry is `"<lesson id>/<step id>"`.
  - `lessonSteps(): Map<string, { subject: string; topic: string; href: string; steps: string[] }>`, exported from `@tintelix/content`. It covers every lesson kind (slider, SQL, API, Linux, DSA), keyed by lesson id. `href` is the lesson page.
  - `predictionCard(id: string): { lessonId: string; stepId: string; title: string; body: string; code: string; ask: string; options: string[]; answer: number; why: string } | null`, exported from `@tintelix/content`. `body` comes from the step's body or text; `code` from its `sql`, `request` or `commands`.

- [ ] **Step 1: Write the failing tests.**
  - `checkQuestions` reports each problem as a string naming the question id:
    - an unknown lesson or step;
    - a duplicate id;
    - a choice answer out of range;
    - a tradeoff option without a `why`;
    - fewer than 3 order items;
    - a number answer of 0 or a non-finite number.
  - `practice.content.test.ts`:
    - `checkQuestions(practiceQuestions, …)` returns `[]`;
    - there are exactly 3 questions for each of `latency-percentiles`, `queueing`, `availability` and `estimation`, and together they use all four types;
    - every `learnCards` id gives a non-null `predictionCard` whose `code` is non-empty;
    - no DSA lesson appears in `learnCards`;
    - every number question's `answer` equals its lesson model's output, where the question names one (a `model` field the test reads: `{ inputs, output }`).
- [ ] **Step 2: Run them and watch them fail.**
  Run `pnpm vitest run packages/schema content/practice`. Expected: FAIL.
- [ ] **Step 3: Implement the checks and the content.**
  - Write the 12 System Design questions against each lesson's steps and model. Use `choice`, `tradeoff`, `number` and `order` at least once across them.
  - Build `learnCards` by reading every SQL, API and Linux predict step. List one only when its title, body, code and question are enough to answer it. Leave out any that needs a data panel, a scene or an earlier step.
  - Record the count kept, and the reason for the ones left out, as a ledger ruling.
- [ ] **Step 4: Run the tests and watch them pass.**
  Run `pnpm vitest run packages/schema content`. Expected: PASS.
- [ ] **Step 5: Commit**
  `feat(content): Practice's question schema, first 12 questions and the prediction cards`

### Task 4: Opening a step, the top bar, recording predictions

**Files:**
- Modify:
  - `apps/web/ui/lesson/LessonPlayer.tsx`
  - `apps/web/ui/TopBar.tsx` and `apps/web/ui/TopBar.test.tsx`
  - `apps/web/ui/sql/Walkthrough.tsx`
  - `apps/web/ui/api/ApiWalkthrough.tsx`
  - `apps/web/ui/shell/ShellWalkthrough.tsx`
- Create:
  - `apps/web/ui/practice/record.ts`
  - `apps/web/ui/practice/record.test.ts`
  - a LessonPlayer `?step=` test beside the existing lesson tests

**Interfaces:**
- Consumes: `Store` (Task 1), `schedule` (Task 2), `predictionCard` and `lessonSteps` (Task 3).
- Produces: `recordPrediction(store: Store, lessonId: string, stepId: string, chosen: number, correct: boolean, now?: Date): Promise<void>`.
  - It always adds an attempt with source `predict`.
  - It creates the card `learn:<lessonId>/<stepId>` only when there is none and the id is in `learnCards`.

- [ ] **Step 1: Write the failing tests.**
  - `record.test.ts`:
    - the first call creates a card and adds an attempt;
    - a second call adds an attempt and leaves the card unchanged;
    - a step not in `learnCards` adds an attempt and no card.
  - `TopBar.test.tsx`:
    - Practice is a link to `/practice`;
    - on `/practice` only Practice is current;
    - on `/system-design/caching` only Learn is current.
  - LessonPlayer: with `?step=<third step id>` in the address, the player opens at index 2, and the address drops `step`.
- [ ] **Step 2: Run them and watch them fail.**
  Run `pnpm vitest run apps/web/ui/practice apps/web/ui/TopBar.test.tsx apps/web/ui/lesson`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The three walkthroughs call `recordPrediction(getStore(), lesson.id, step.id, i, i === step.predict.answer)` in their `onPick`.
  - LessonPlayer passes `startStep` from a `?step=` id when it names a step, else the saved step, then removes `step` from the address.
- [ ] **Step 4: Run the tests and watch them pass.**
- [ ] **Step 5: Commit**
  `feat(web): lesson predictions become Practice cards; ?step= opens a diagram lesson's step; Practice in the top bar`

### Task 5: The Practice page, review sessions and Home's card

**Files:**
- Create:
  - `apps/web/app/practice/page.tsx` (metadata plus `<PracticeView />`)
  - `apps/web/ui/practice/PracticeView.tsx`
  - `apps/web/ui/practice/ReviewSession.tsx`
  - `apps/web/ui/practice/QuestionCard.tsx`
  - `apps/web/ui/practice/DueCard.tsx`
  - `apps/web/ui/practice/practice.css`
  - `apps/web/ui/practice/PracticeView.test.tsx`
  - `apps/web/ui/practice/ReviewSession.test.tsx`
  - `apps/web/ui/practice/DueCard.test.tsx`
- Modify: `apps/web/app/page.tsx` (adds `<DueCard />`)

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces:
  - `loadPractice(store: Store, now: Date): Promise<PracticeData>`, in `apps/web/ui/practice/data.ts`.
  - `PracticeData = { available: boolean; due: SessionCard[]; newToday: SessionCard[]; next: Date | null; topics: TopicMastery[]; subjects: SubjectMastery[]; weakest: TopicMastery | null; all: SessionCard[] }`
  - `SessionCard = { id: string; subject: string; topic: string; lessonId: string; level: number; href: string; question: Question | PredictionCard }`
  - `answerCard(store: Store, card: SessionCard, answer: Answer, ms: number, now: Date): Promise<boolean>`: it marks the answer, adds a `practice` attempt and schedules the card.

- [ ] **Step 1: Write the failing tests.**
  - PracticeView:
    - an empty store shows "No cards yet" with a link to `/`;
    - with storage unavailable the page also says "Answers won't be kept in this browser";
    - with 2 due cards and 3 new questions it shows "Due today: 5 cards" and Start review;
    - Mastery lists only subjects with answers, and Weakest topic appears once a topic has 3 answers.
  - ReviewSession:
    - picking an option marks it, shows Right or Not quite with the `why`, and shows a "Go to the lesson step" link whose `href` ends `?step=<step id>`;
    - Next moves to "2 of 2";
    - the end screen shows how many were right and links to `/practice`;
    - a number card accepts "1,000".
  - DueCard: hidden when nothing is due or storage is unavailable; "5 cards to review" linking to `/practice` otherwise.
- [ ] **Step 2: Run them and watch them fail.**
  Run `pnpm vitest run apps/web/ui/practice`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The pages are client components that load from `getStore()` in an effect.
  - Reaching a question's step is decided by `getProgress(lessonId).furthestStep` against the step's index in `lessonSteps()`.
  - The day's new count is kept in the pref `practice.new` as `{ day: "YYYY-MM-DD", count }`.
  - "Practise anyway" draws all cards, soonest due first, capped at 20. A topic's Practise draws that topic's cards plus its unseen reached questions.
  - A session's list is fixed at start.
- [ ] **Step 4: Run the tests and watch them pass.**
- [ ] **Step 5: Commit**
  `feat(web): the Practice page, review sessions and Home's Due today card`

### Task 6: Smoke and checks

**Files:** Modify `apps/web/e2e/lesson_smoke.py`. Add `practice_flow` and put it in the run list.

- [ ] **Step 1: Write `practice_flow`.**
  1. Open `/system-design/latency-percentiles`, step through to the last step, then open `/practice`.
  2. Expect "Due today:" with at least 3 new cards.
  3. Start review, answer the first card, and expect a "Go to the lesson step" link containing `?step=`.
  4. Finish, then expect Home to show the Due today card or none, consistently with what's left.
  5. Open `/sql/having`, answer the predict on step `both`, then open `/practice`. Expect SQL under Mastery.
- [ ] **Step 2: Run the checks.**
  - `timeout 590 pnpm vitest run`
  - `pnpm -w run lint`
  - `pnpm typecheck`
  - `(cd apps/web && timeout 560 npx next build)`
  - dev server, then `python3 /tmp/smk/run.py http://localhost:3123 practice_flow subject_page latency_flow sql_select_flow` (or the nearest SQL flow)
  - screenshots of `/practice`, a session card and Home at 1440×900 and 390×844
  Expected: all clean.
- [ ] **Step 3: Commit**
  `test(web): smoke-check Practice`
