# Practice PR 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add 78 Practice questions for System Design modules 2–8 and clear PR 1's six leftover issues.

**Architecture:** The engine fixes live in `@tintelix/practice` (the due-date clamp) and `apps/web/ui/practice/data.ts` (site order, leaving out gone content). The session fixes live in `ReviewSession`, `PracticeView`, `QuestionCard` and the top bar. Questions are TypeScript content files checked by `checkQuestions` and the content tests, one file per lesson as in module 1.

**Tech Stack:** TypeScript, Zod, ts-fsrs ^5, Next.js 16, React 19, Vitest (jsdom), Testing Library, Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-27-practice-pr2-design.md`, under `docs/superpowers/specs/2026-12-27-practice-design.md`.

## Global Constraints

- 3 questions per lesson for the 26 lessons of modules 2–8; each lesson's 3 questions test 3 different steps; each module uses all four types.
- Number answers match the lesson's model to the answer's precision, and every number question names a `trap` that the 25% margin marks wrong.
- Copy: plain English, no em dashes. CSS uses a `px-` prefix and no `!important`.
- Home and the top bar must load no lesson content, Zod or ts-fsrs (`light_pages_skip_engine`).
- Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`.
- Commits are unsigned (`git -c commit.gpgsign=false commit`).

## Review Focus

1. **A due date across a daylight-saving change** (00:30 on 1 Nov 2026 in New York) is never before the next local midnight. Test in Task 1.
2. **A stored card whose question was removed** doesn't show as Next card, in mastery or as the weakest topic, and a topic's session never opens empty. Test in Task 1.
3. **Clicking the top bar's Practice tab mid-session** shows the overview with fresh counts. Test in Task 2.
4. **A question whose answer the lesson doesn't support.** Checked by the content-check pass in Task 6, since no automated test can read the lesson's meaning.
5. **Two questions on the same step, or a module missing a type.** Caught by the coverage test in Task 3, which each content task extends.

---

### Task 1: Site order, the due-date clamp, and leaving out gone content

**Files:**
- Modify: `packages/practice/src/index.ts`, `packages/practice/src/practice.test.ts`
- Modify: `apps/web/ui/practice/data.ts`
- Create: `apps/web/ui/practice/data.test.ts`

**Interfaces:**
- Consumes: `subjects` from `@tintelix/content` (modules → lessons → `id`).
- Produces:
  - `practiceIndex()` returns its questions sorted by subject, module and lesson order from `subjects`, then by step index (ties keep file order);
  - `loadPractice` uses only cards that `toSessionCard` resolves;
  - `schedule()` never returns a due date before the next local midnight after `now`.

- [ ] **Step 1: Write the failing tests**
  - `practice.test.ts`, "never brings a card back the same day across a clock change":
    - set `process.env.TZ = "America/New_York"` and restore it after;
    - schedule a wrong answer at `new Date(2026, 10, 1, 0, 30)`;
    - expect `new Date(due) >= new Date(2026, 10, 2)`.
  - `data.test.ts`:
    - "new questions come in site order, then step order": in `practiceIndex().questions`, the index of `queueing-the-last-few-percent` (step `the-curve`) is below that of `queueing-ninety-busy` (step `evening-peak`), and every `latency-percentiles` question comes before every `queueing` one;
    - "cards whose content is gone are left out": put a card `q:gone-question` (lesson `caching`, topic Caching) due in 3 days, plus 3 practice attempts on it, into a fake-indexeddb store. Then `loadPractice` gives `next === null`, `subjects` without "System Design", `weakest === null`, `cards` empty, and `topicCards("caching")` empty.
- [ ] **Step 2: Run** `pnpm vitest run packages/practice apps/web/ui/practice/data.test.ts`. Expected: FAIL on all three.
- [ ] **Step 3: Implement.**
  - `schedule`: `due = max(fsrs due, nextMidnight(now))`, importing the midnight helper from `./due` (export it there as `nextMidnight`).
  - `practiceIndex`: sort as above, using a lesson-order map built from `subjects`; a lesson not in any subject sorts last.
  - `loadPractice`: filter `cards` to resolvable ids before `mastery`, `nextDue`, `soonest` and `seen`. `seen` keeps every stored id, so a gone card's question is never offered as new.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then `pnpm vitest run apps/web/ui/practice packages`. Expected: PASS.
- [ ] **Step 5: Commit** `fix(practice): new questions in site order, no same-day return across a clock change, gone cards left out`

### Task 2: The session's heading, end screen, top-bar exit and names

**Files:**
- Create: `apps/web/ui/practice/events.ts`
- Modify:
  - `apps/web/ui/practice/ReviewSession.tsx`, `PracticeView.tsx`, `QuestionCard.tsx`;
  - `apps/web/ui/TopBar.tsx`;
  - the tests beside each;
  - `apps/web/e2e/lesson_smoke.py` (`practice_flow` reads "Card 1 of 3").

**Interfaces:**
- Produces:
  - `PRACTICE_HOME = "tintelix:practice-home"`, the event name, in `events.ts` (no other imports);
  - `answerCard` unchanged;
  - `ReviewSession` gains no new props.

- [ ] **Step 1: Write the failing tests**
  - `ReviewSession.test.tsx`:
    - the heading `getByRole("heading", { name: "Card 1 of 2" })`;
    - after Finish, the end screen's h2 has the focus and the text "Next card: in 3 days" appears. The store has just scheduled two right answers on 27 Dec 2026 10:00, due on 30 Dec.
  - Copy for the next card:
    - "Next card: tomorrow" for the next local day;
    - "Next card: in N days" up to 6;
    - otherwise "Next card: <weekday> <day> <month>";
    - nothing when no card is scheduled.
  - `PracticeView.test.tsx`:
    - start a review, then `window.dispatchEvent(new Event(PRACTICE_HOME))`; expect the heading "Practice" and the button "Start review" again;
    - a topic's button is named "Practise NULL".
  - `TopBar.test.tsx`: on `/practice`, clicking Practice dispatches `PRACTICE_HOME` (spy on `window.dispatchEvent`); on `/`, it doesn't.
  - `QuestionCard`, via `ReviewSession.test.tsx`: the number box is `getByRole("textbox", { name: "Your answer, in a second" })` for `estimation-average-rate`. Other tests use `{ name: /^Your answer/ }`.
- [ ] **Step 2: Run** `pnpm vitest run apps/web/ui/practice apps/web/ui/TopBar.test.tsx`. Expected: FAIL on each new assertion.
- [ ] **Step 3: Implement.**
  - `ReviewSession`:
    - the count is an `h2.px-count` reading "Card i of n";
    - keep a promise chain of the session's saves;
    - when done, await it, then `loadPractice(store, now()).next`, and show the line under the score;
    - the end h2 has `tabIndex={-1}` and is focused on mount.
  - `PracticeView`: listens for `PRACTICE_HOME`; on it, clear the session and reload.
  - `TopBar`: the Practice link's `onClick` dispatches the event when the path already starts with `/practice`.
  - Topic buttons: `aria-label={`Practise ${t.topic}`}`; the weakest topic's button stays "Practise it".
  - Number box: `aria-label={q.unit ? `Your answer, in ${q.unit}` : "Your answer"}`.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then `pnpm -w run lint` and `pnpm typecheck`. Expected: exit 0.
- [ ] **Step 5: Commit** `fix(web): a session heading, the next card on the end screen, the top bar leaves a session, named buttons`

### Task 3: Module 2, Scaling out (5 lessons, 15 questions)

**Files:**
- Create: `content/practice/system-design/{vertical-horizontal-scaling,load-balancing,proxies,health-checks,stateless-services}.ts`
- Modify: `content/practice/index.ts`, `content/practice/practice.content.test.ts`

**Interfaces:**
- Produces:
  - the coverage test "has 3 questions on 3 different steps for each covered lesson, and every type in each covered module";
  - `COVERED` is a list of module titles that Tasks 4–5 extend.

- [ ] **Step 1: Write the failing test.**
  - Replace the module 1 coverage test with the coverage test above.
  - Read modules and lessons from `subjects`, filtered to System Design and the titles in `COVERED = ["Measuring systems", "Scaling out"]`.
  - For each lesson: 3 questions with 3 distinct `step`s.
  - For each module: the set of types equals all four.
- [ ] **Step 2: Run** `pnpm vitest run content/practice`. Expected: FAIL for `vertical-horizontal-scaling`.
- [ ] **Step 3: Write the 15 questions.**
  - Read each lesson's `steps.ts`, `model.ts` and `cheatsheet.ts` first.
  - Each question's `why` is grounded in the step's own text or model.
  - Number questions carry `model` (inputs from the lesson's defaults or a slider position the step uses) and a `trap`.
  - Export `<camelCase>Questions` from each file and add them to `practiceQuestions`, in lesson order.
- [ ] **Step 4: Run** `pnpm vitest run content/practice packages/schema`. Expected: PASS (the check, the models, the traps, coverage).
- [ ] **Step 5: Commit** `feat(content): Practice questions for System Design module 2, Scaling out`

### Task 4: Modules 3 and 4, Speed and Data storage (9 lessons, 27 questions)

Same shape as Task 3:
- `COVERED` gains "Speed" and "Data storage";
- files for `caching`, `cdn`, `sql-vs-nosql`, `indexing`, `replication`, `sharding`, `consistent-hashing`, `bloom-filters`, `object-storage`.

The RED run fails for `caching`. Commit: `feat(content): Practice questions for System Design modules 3 and 4, Speed and Data storage`

### Task 5: Modules 5 to 8 (12 lessons, 36 questions)

Same shape as Task 3:
- `COVERED` gains "Consistency", "Messaging and reliability", "Services" and "Staying up";
- files for `cap-theorem`, `consistency-models`, `distributed-transactions`, `message-queues`, `idempotency`, `rate-limiting`, `fan-out`, `api-gateway`, `monolith-vs-microservices`, `retries-and-circuit-breakers`, `leader-election`, `multi-region`.

The RED run fails for `cap-theorem`. Commit: `feat(content): Practice questions for System Design modules 5 to 8`

### Task 6: Content check, smoke and checks

**Files:** Modify `apps/web/e2e/lesson_smoke.py` if the checks need it.

- [ ] **Step 1: Content-check pass.**
  - Dispatch a fresh reviewer on the most capable model with the 26 lessons' `steps.ts`, `model.ts` and question files.
  - It reports any question whose marked answer the lesson doesn't support, whose wrong options are arguably right, or whose `why` contradicts the lesson.
  - Fix each report test-first where a test can catch it (a model figure, a trap); otherwise fix the text and record the ruling.
- [ ] **Step 2: Run the checks.**
  - `timeout 590 pnpm vitest run`
  - `pnpm -w run lint`
  - `pnpm typecheck`
  - `(cd apps/web && timeout 560 npx next build)`
  - dev server, then `python3 /tmp/smk/run.py http://localhost:3123 practice_flow light_pages_skip_engine home_start_here scaling_flow cdn_flow`
  - screenshots of a module 2 question at 1440×900 and 390×844

  Expected: all clean.
- [ ] **Step 3: Commit** any fixes: `fix(content): content-check findings for System Design modules 2-8`
