# Practice DSA question types, PR 2 (Trace cards) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The DSA lessons' 41 predictions come back as Practice cards, each drawn on its paused frame with the code covered until answered. Home's Practice data gets slimmed, and PR 1's minors are cleared.

**Architecture:**
- `content` lists the DSA predictions as learn cards, and `dsaPredictionCard` describes each one.
- The DSA page records predictions through `recordPrediction`, and Practice backfills ones answered before.
- A `DsaFrameCard`, loaded on demand, traces the run in the browser, draws the paused frame with the lesson's structure scene and code panel, and plays the next move after an answer.

**Tech Stack:** TypeScript, React 19, Next 16 (`next/dynamic`), Vitest (jsdom, fake-indexeddb), `@tintelix/dsa` (`trace`, `resolveAnchor`, `parseListing`), `@tintelix/stage` (`createStructureScene`), Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-30-practice-dsa-trace-design.md`

## Global Constraints

- **Card ids and level:** `learn:<lesson id>/<step id>`, level 1, as `recordPrediction` already does.
- **The card's paused frame** is `resolveAnchor(trace(algo, preset.input).frames, predict.at)`, with the run `step.run ?? first run` and the preset `step.preset ?? first preset`, as the lesson does.
- **Card copy:**
  - the eyebrow is `DSA · <topic>`, and the question header is `Predict the next move`;
  - the verdict is `Right: <option>.` or `Not quite: it's <option>.`;
  - the cover reads `Answer first: the code can give it away.`, with the button `Show the code`.
- **Home's index:** under 16,000 B gzipped, with keys `fresh`, `learn` and `walk`.
- **Commits:** unsigned. Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`.

## Review Focus

1. **The paused frame:** every one of the 41 cards pauses on the frame its lesson step pauses on (`stepSlice(...).predictAt`), not on the step's first frame. Tested in Task 3.
2. **A prediction answered before this release** (pref only) becomes a card once. Running the backfill again adds no second attempt or card, and it never overwrites a card made in the lesson. Tested in Task 2.
3. **The code:** it stays covered until answered, and "Show the code" reveals it without answering. Tested in Task 3.
4. **On a 390 px phone:** the stage, the code panel and the options never scroll the page sideways. Checked by the smoke flow in Task 5.
5. **Home:** it stays light (no DSA, stage or content-algorithm code), and its index stays under the bound. Tested in Task 1, and by the light-pages check.

---

### Task 1: Slim Home's index

**Files:** `apps/web/ui/practice/due.ts` (`PracticeIndex.learn`, used by `countDue`), `apps/web/ui/practice/data.ts`, `apps/web/ui/practice/data.test.ts`, `apps/web/ui/practice/DueCard.test.tsx` (if it reads `cards`).

**Interfaces:** Produces `PracticeIndex = { fresh: FreshEntry[]; learn: string[]; walk: string[] }`, where `learn` holds the card ids that are never new.

- [ ] **Step 1: Write the failing tests.**
  - The size test asserts `< 16_000` and keys `["fresh", "learn", "walk"]`, and that no fresh entry has `place`.
  - "counts a due prediction card on Home": `countDue` counts a stored `learn:` card that is due.
- [ ] **Step 2: Run them to see them fail.** Run `timeout 300 pnpm vitest run apps/web/ui/practice/data.test.ts`.
- [ ] **Step 3: Implement.** `countDue`'s known set becomes the fresh cards plus `learn`.
- [ ] **Step 4: Run them to see them pass.**
- [ ] **Step 5: Commit.** `perf(practice): Home's index lists only the cards that are never new`.

### Task 2: DSA predictions become cards

**Files:**
- `content/practice/learn.ts`, `content/index.ts` (`dsaPredictionCard`, `DsaPredictionCard`), `content/practice/practice.content.test.ts`
- `apps/web/ui/dsa/DsaLessonView.tsx` and `DsaLessonView.predict.test.tsx`
- `apps/web/ui/practice/record.ts` (`backfillDsaPredictions`) and its test (`record.test.ts`)
- `apps/web/ui/practice/data.ts` (`loadPractice` calls the backfill first)

**Interfaces:** Produces `dsaPredictionCard(id: string): DsaPredictionCard | null`, where `DsaPredictionCard = { lessonId; slug; stepId; title; run; preset; at: Anchor; ask; options; answer }`. Also produces `backfillDsaPredictions(store: Store, now?: Date): Promise<void>`.

- [ ] **Step 1: Write the failing tests.**
  - **content:**
    - "lists every DSA prediction as a Practice card";
    - "describes each DSA prediction card with its run, preset and anchor";
    - every DSA learn card resolves.
  - **predict test:** "a picked prediction is kept as a Practice attempt and makes its card".
  - **record test:**
    - "turns a prediction answered before into its card once";
    - "leaves a card made in the lesson alone".
- [ ] **Step 2: Run them to see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them to see them pass.**
- [ ] **Step 5: Commit.** `feat(practice): DSA predictions come back as Practice cards`.

### Task 3: The DSA frame card

**Files:**
- Create: `apps/web/ui/practice/DsaFrameCard.tsx` and `DsaFrameCard.test.tsx`
- Modify: `apps/web/ui/practice/data.ts` (`CardContent` kind `dsa`, `toSessionCard`, `isRight`)
- Modify: `apps/web/ui/practice/ReviewSession.tsx` (load `DsaFrameCard` with `next/dynamic`)
- Modify: `apps/web/ui/practice/PracticeView.tsx` (empty-state copy) and `apps/web/app/practice/page.tsx` (`dsa.css`)
- Modify: `apps/web/ui/practice/practice.css`, `ReviewSession.test.tsx` and `data.test.ts`

**Interfaces:**
- Consumes: `dsaPredictionCard`.
- Produces: `DsaFrameCard({ card, result, onAnswer })`, where `card.content.kind === "dsa"`.

- [ ] **Step 1: Write the failing tests.**
  - **`DsaFrameCard.test.tsx`:**
    - "pauses on the lesson's prediction frame, for every DSA prediction": the scene's `data-site` equals the site of the `stepSlice` `predictAt` frame;
    - "covers the code until answered, and Show the code reveals it without answering";
    - "an answer plays the next move: the next frame's note, the next line lit, the code uncovered";
    - "shows the verdict with the right option".
  - **`data.test.ts`:** "makes a DSA prediction's card, with its run, preset and anchor, marked by its option".
  - **`ReviewSession.test.tsx`:** "runs a DSA prediction card and records its answer".
  - **`PracticeView` copy:** the empty state mentions DSA, if a test pins it.
- [ ] **Step 2: Run them to see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them to see them pass.**
- [ ] **Step 5: Commit.** `feat(practice): a DSA prediction card on its paused frame`.

### Task 4: PR 1's minors

**Files:**
- `content/practice/dsa/patterns.ts` (spot-11)
- `content/practice/practice.content.test.ts` (giveaway prefixes and words, the TypeScript/Python rule over all DSA questions)
- `apps/web/ui/practice/PracticeView.test.tsx`
- `apps/web/ui/practice/PracticeView.tsx` and `ReviewSession.tsx` (doc comments)

- [ ] **Step 1: Write the failing tests.**
  - The matcher's guard asserts that `memoi*` doesn't match "memory", `recursi*` doesn't match "recurring", `big o` matches "Big O" but not "big order", and `top k` matches "top k".
  - "spot-11 asks a question": its prompt ends with "?" or "."… and has a sentence asking who goes in. Pinned in "keeps the final review's content rulings".
- [ ] **Step 2: Run them to see them fail.**
- [ ] **Step 3: Implement.**
  - Mark prefixes with `*`; every other entry is a whole word or phrase.
  - Point the TypeScript/Python rule at `allQuestions`.
  - Move the comments.
- [ ] **Step 4: Run them to see them pass.**
- [ ] **Step 5: Commit.** `chore(practice): PR 1's leftovers`.

### Task 5: Smoke flows

**Files:** `apps/web/e2e/lesson_smoke.py` (`dsa_prediction_cards_flow` and `dsa_prediction_cards_phone`)

- [ ] **Step 1: Write the flows.**
  1. Answer the hashing lesson's `buckets` prediction in the lesson.
  2. On Practice, the card shows the stage drawn, the code covered and the question.
  3. The right pick shows "Right:", the next move's note, and the code.
  4. At 390 px, the page stays 390 px wide.
- [ ] **Step 2: Run them.** Run `timeout 580 python3 /tmp/smk/run.py http://localhost:3123 dsa_prediction_cards_flow dsa_prediction_cards_phone practice_flow`. Expected: all `ok`.
- [ ] **Step 3: Commit.** `test(e2e): DSA predictions come back as Practice cards`.

## Final checks (before the review package)

- Run `timeout 590 pnpm vitest run`, `pnpm -w run lint` and `pnpm typecheck`. Expected: exit 0.
- Run `(cd apps/web && timeout 590 pnpm build)` and `python3 /tmp/x/light.py`. Expected: exit 0, and the light pages are clean (Home loads no DSA code).
- Run the smoke flows `dsa_prediction_cards_flow`, `dsa_prediction_cards_phone`, `dsa_pattern_drill_flow`, `practice_flow`, `dsa_hashing_flow` and `home_start_here`. Expected: all `ok`.
