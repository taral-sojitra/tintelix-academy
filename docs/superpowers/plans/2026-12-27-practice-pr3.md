# Practice PR 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add 87 Practice questions for System Design's case studies (modules 9–13), fix PR 2's leftovers and two lesson slips.

**Architecture:**
- Questions are TypeScript content files checked by `checkQuestions` and the content tests, one file per lesson as before.
- The leftovers touch `QuestionCard` (the label and the day-seeded shuffle), `TopBar` (modified clicks), the practice package test, `data.ts` tests and two lessons' step text.

**Tech Stack:** TypeScript, Zod, Next.js 16, React 19, Vitest (jsdom), Testing Library, Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-27-practice-pr3-design.md` (with PR 2's and the Practice design's rules).

## Global Constraints

- 3 questions per lesson for the 29 lessons of modules 9–13, on 3 different steps; all four types in each module.
- Number answers match the lesson's model to the answer's precision, and each has a `trap` outside the 25% margin.
- In each module, the right option is at most 1.5× the longest wrong one, and is the longest at most half the time.
- Copy: plain English, no em dashes. CSS: a `px-` prefix and no `!important`.
- Home and the top bar load no lesson content, Zod or ts-fsrs.
- Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`. Commits are unsigned.

## Review Focus

1. **A card already on screen when the date changes** keeps its option order. Test in Task 1.
2. **A middle-click or Ctrl/Cmd-click on the Practice tab** mid-session leaves the session open. Test in Task 1.
3. **A case-study question whose answer the lesson doesn't support,** or whose prompt allows another reading. Checked by the content-check pass in Task 6.
4. **A case study listed under another subject too** still gets its questions in System Design's order. Covered by PR 2's order test, which reads the whole System Design subject.
5. **A unit the label map doesn't know** still gets a sensible label: "Your answer (unit)". Test in Task 1.

---

### Task 1: PR 2's leftovers in the app

**Files:**
- Modify:
  - `apps/web/ui/practice/QuestionCard.tsx` and `QuestionCard.test.tsx`;
  - `apps/web/ui/practice/ReviewSession.tsx` and its test;
  - `apps/web/ui/TopBar.tsx` and `TopBar.test.tsx`;
  - `apps/web/ui/practice/data.test.ts`, `PracticeView.test.tsx`, `due.ts`;
  - `packages/practice/src/practice.test.ts`.

**Interfaces:**
- Produces:
  - `QuestionCard` takes a `day: string` prop (`YYYY-MM-DD`) that seeds the option order, held with `useState` for the card's life;
  - `ReviewSession` passes `dayKey(now())`;
  - `answerLabel(unit?: string): string` is exported from `QuestionCard.tsx`.

- [ ] **Step 1: Write the failing tests.**
  - `QuestionCard.test.tsx`:
    - With one fixed `day`, the position test passes as before.
    - Across the days `2026-12-01` to `2026-12-07`, at least 80% of choice and trade-off questions show at least 2 different orders.
    - Re-rendering a mounted card with a new `day` keeps its order.
    - `answerLabel("%")` is "Your answer (percent)", `"ms"` gives "(milliseconds)", `"s"` gives "(seconds)", `"GB"` gives "(gigabytes)", `"a second"` gives "(per second)", `"requests"` gives "(requests)", and no unit gives "Your answer".
  - `TopBar.test.tsx`: on `/practice`, a click with `ctrlKey`, with `metaKey`, and with `button: 1` dispatches no `PRACTICE_HOME`.
  - `data.test.ts`: `nextCardText` gives "tomorrow" for the next day, "in 4 days", and "Monday 4 January" for 4 Jan 2027 from 27 Dec 2026.
  - `PracticeView.test.tsx`: with one card due on 30 Dec and nothing due today, the page shows "Nothing due today" and "Next card: in 3 days".
  - `practice.test.ts`: the DST test restores an unset TZ by deleting it. To test that, run its body with TZ unset and expect `process.env.TZ` to be `undefined` after.
- [ ] **Step 2: Run** `pnpm vitest run apps/web/ui packages/practice`. Expected: FAIL on each new assertion.
- [ ] **Step 3: Implement.**
  - The day seed: `optionOrder(n, `${id}:${day}`)`.
  - The label map is the design's list.
  - TopBar returns early when `e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0`.
  - The DST test uses `tz === undefined ? delete process.env.TZ : (process.env.TZ = tz)`.
  - Fix the comment in `due.ts`.
- [ ] **Step 4: Run** the same command, then lint and typecheck. Expected: PASS and exit 0.
- [ ] **Step 5: Commit** `fix(web): options reshuffle day to day, natural number-box labels, modified clicks keep a session`

### Task 2: Two lesson slips and the CDN question

**Files:** `content/system-design/distributed-transactions/{steps,model,model.test}.ts`, `content/system-design/bloom-filters/{steps,model.test}.ts`, `content/practice/system-design/cdn.ts`

- [ ] **Step 1: Write the failing tests.**
  - The distributed transactions recap's text names two-phase commit's lock time from an output that reads "40 ms" at the recap's settings (for example `twoPhaseLockMs`).
  - The Bloom filters recap's text contains "of missing keys" next to `{fpPct}`.
  - The content test: `cdn-round-trips`' prompt contains "20 ms".
- [ ] **Step 2: Run** `pnpm vitest run content/system-design/distributed-transactions content/system-design/bloom-filters content/practice`. Expected: FAIL.
- [ ] **Step 3: Implement** the output and the two text changes. The CDN prompt gives the server's 20 ms, and its why reads "4 × 192 ms ≈ 767 ms, plus 20 ms: about 787 ms".
- [ ] **Step 4: Run** the same command, plus `apps/web/ui/lesson/lesson-guard.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** `fix(content): two-phase commit's 40 ms in the recap, what a Bloom filter's 0.82% means, the CDN question's server time`

### Task 3: Module 9, the method and the classics (8 lessons, 24 questions)

**Files:**
- Create: `content/practice/system-design/{design-method,url-shortener,unique-ids,key-value-store,distributed-rate-limiter,web-crawler,search-engine,search-autocomplete}.ts`
- Modify: `content/practice/index.ts`, `content/practice/practice.content.test.ts` (`COVERED` gains the module's title)

- [ ] **Step 1:** Add "Case studies: the method and the classics" to `COVERED`.
- [ ] **Step 2: Run** `pnpm vitest run content/practice`. Expected: FAIL for `design-method`.
- [ ] **Step 3: Write the 24 questions** from each lesson's rendered steps and model (the same rules as PR 2), and register them in lesson order after module 8.
- [ ] **Step 4: Run** `pnpm vitest run content/practice packages/schema`. Expected: PASS, including the length tests.
- [ ] **Step 5: Commit** `feat(content): Practice questions for System Design module 9`

### Task 4: Module 10, social and real time (7 lessons, 21 questions)

Same shape as Task 3:
- the files are for `notification-service`, `photo-feed`, `chat-app`, `proximity-service`, `nearby-friends`, `ride-hailing` and `maps-navigation`;
- `COVERED` gains "Case studies: social and real time".

Commit: `feat(content): Practice questions for System Design module 10`

### Task 5: Modules 11 to 13 (14 lessons, 42 questions)

Same shape as Task 3:
- the files are for `video-streaming`, `file-sync`, `object-store-internals`, `email-service`, `message-queue-design`, `metrics-alerting`, `click-aggregation`, `leaderboard`, `rag-serving`, `hotel-booking`, `orders-inventory`, `payment-system`, `digital-wallet` and `stock-exchange`;
- `COVERED` gains the three module titles. When it lists all 13, the coverage test also checks that every System Design lesson has its questions.

Commit: `feat(content): Practice questions for System Design modules 11 to 13`

### Task 6: Content check, smoke and checks

- [ ] **Step 1: Content-check pass.**
  - Dispatch a fresh reviewer on the most capable model with the 29 lessons rendered and their question files.
  - Fix each report: test-first where a test can catch it, otherwise in the text, with a ruling.
- [ ] **Step 2: Run the checks.**
  - `timeout 590 pnpm vitest run`
  - `pnpm -w run lint`
  - `pnpm typecheck`
  - `(cd apps/web && timeout 560 npx next build)`
  - dev server, then `python3 /tmp/smk/run.py http://localhost:3123 practice_flow light_pages_skip_engine home_start_here txn_flow bloom_flow`
  - screenshots of a case-study card at 1440×900 and 390×844

  Expected: all clean.
- [ ] **Step 3: Commit** any fixes: `fix(content): content-check findings for the case studies`
