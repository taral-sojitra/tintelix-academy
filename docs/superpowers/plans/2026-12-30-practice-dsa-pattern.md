# Practice DSA question types, PR 1 (Spot the pattern) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 42 Spot the pattern cards join Practice: a statement, four lesson topics, the signal, plus a drill. PR 3's five deferred minors are cleared.

**Architecture:**
- A `pattern` question type joins the bank's `Question` union, marked like a choice question.
- The cards live in `content/practice/dsa/patterns.ts`.
- Practice's data layer:
  - gives them a multi-lesson unlock and a queue place at lesson 23;
  - keeps them out of topic sessions;
  - offers them as a drill.
- QuestionCard draws a neutral eyebrow and the signal.

**Tech Stack:** TypeScript, zod, React 19, Vitest (jsdom, fake-indexeddb), Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-30-practice-dsa-pattern-design.md` (under `2026-12-27-practice-design.md`)

## Global Constraints

- **Pattern ids:** `spot-01` to `spot-42`, card ids `q:spot-NN`, level 2, step `spot`.
- **Options:** four distinct lesson ids, all from the DSA lessons 2–22 (`dsa-arrays-big-o` to `dsa-greedy-intervals`). `options[answer] === lesson`.
- **Card copy:**
  - the eyebrow is `DSA · Spot the pattern`;
  - the verdict is `Right.` or `Not quite: it's <topic>.`, followed by `The signal: <signal>`;
  - the drill section reads `<N> problem statements unlocked`, and its button `Practise spotting patterns`.
- **Home's index:** under 22,000 B gzipped.
- **Commits:** unsigned. Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`.

## Review Focus

1. **A card whose options name a lesson the learner hasn't reached:** it stays locked even when its own lesson's `spot` step is reached. Tested in Task 3.
2. **A topic session for a lesson that is some pattern card's answer:** it shows no pattern card, new or due. Tested in Task 3.
3. **New pattern cards in the main queue:** they come after every unlocked DSA lesson 2–22 card, never beside their own lesson's cards, and never two with the same answer in a row. Tested in Tasks 2 and 3.
4. **The eyebrow and anything else shown before answering:** no topic name except among the options. Tested in Task 3.
5. **A statement that a near miss also solves well,** or that names a giveaway word. Checked by the content test in Task 2, and by the reviewer reading all 42.

---

### Task 1: The `pattern` question type

**Files:**
- Modify: `packages/schema/src/practice.ts`, `packages/schema/src/practice.test.ts`
- Modify: `packages/practice/src/index.ts` (`mark`) and its test

**Interfaces:**
- Produces: `Question` with `{ ...base, type: "pattern"; options: [string, string, string, string]; answer: number; signal: string }`.

- [ ] **Step 1: Write the failing tests.**
  - schema: "accepts a pattern question with four lesson options and a signal";
  - schema: "rejects a pattern question with three options or no signal";
  - `checkQuestions`: "flags a pattern answer that isn't one of its options";
  - practice: "marks a pattern answer right only at its index".
- [ ] **Step 2: Run them to see them fail.** Run `timeout 300 pnpm vitest run packages/schema packages/practice`. Expected: FAIL.
- [ ] **Step 3: Implement.** Add the union member and the answer-range check, and make `mark` treat `pattern` as `choice`.
- [ ] **Step 4: Run them to see them pass.** Then run `pnpm typecheck`. Expected: PASS, though typecheck may flag switch sites in `apps/web` (QuestionCard's `rightAnswer` and options). Give those minimal branches now, and Task 3 finishes them.
- [ ] **Step 5: Commit.** `feat(practice): a pattern question type: a statement and four lesson topics`.

### Task 2: The 42 statements

**Files:**
- Create: `content/practice/dsa/patterns.ts` (`patternQuestions`)
- Modify: `content/practice/index.ts` (append after the DSA lessons' questions)
- Modify: `content/practice/practice.content.test.ts`

**Interfaces:**
- Consumes: the `pattern` type from Task 1.
- Produces: `practiceQuestions` including the 42 `spot-NN` questions.

- [ ] **Step 1: Write the failing content tests,** describe "Spot the pattern":
  - "has 42 pattern questions, two for each of lessons 2–22";
  - "offers four different lessons from 2–22, the right one the question's own, on its spot step at level 2";
  - "never names an option's topic or a word that gives an option away";
  - "never puts two questions with the same answer next to each other";
  - "gives each a signal of one sentence".
- [ ] **Step 2: Run them to see them fail.** Run `timeout 300 pnpm vitest run content/practice`. Expected: FAIL, with 0 pattern questions.
- [ ] **Step 3: Write the statements.** Then filter `pattern` out of the bank-wide tests whose rules are for the per-lesson bank, such as "3 questions on 3 different steps" and the option-length rules, and ledger each filter.
- [ ] **Step 4: Run them to see them pass.** Run the same command. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(practice): 42 Spot the pattern statements for DSA lessons 2–22`.

### Task 3: Pattern cards in Practice

**Files:**
- Modify: `apps/web/ui/practice/due.ts` (`FreshEntry.also?: [string, number][]`; `unlocked` needs every `also` step)
- Modify: `apps/web/ui/practice/data.ts`:
  - `toSessionCard` swaps option ids for topics;
  - `practiceIndex` sorts pattern entries at lesson 23's `spot` step and gives them `also`;
  - `topicCards` leaves pattern cards out;
  - `PracticeData.patternCards` is added.
- Modify: `apps/web/ui/practice/QuestionCard.tsx` (eyebrow, options, verdict)
- Modify: `apps/web/ui/practice/PracticeView.tsx` (the drill section)
- Modify: the tests `data.test.ts`, `QuestionCard.test.tsx` and `PracticeView.test.tsx`

**Interfaces:**
- Consumes: `patternQuestions` via `practiceQuestions`.
- Produces: `PracticeData.patternCards: SessionCard[]`.

- [ ] **Step 1: Write the failing tests.**
  - **`data.test.ts`:**
    - "keeps a pattern card locked until every lesson its options name has reached its spot step": reaching only the answer lesson's spot leaves it out of `fresh`; reaching all four puts it in;
    - "puts new pattern cards after every lesson 2–22 card, at lesson 23's spot step";
    - "shows a pattern card's options as lesson topics";
    - "leaves pattern cards out of a topic's session": no fresh or due pattern card in `topicCards(answerLesson)`;
    - "offers every unlocked pattern card, seen or new, as the drill".
  - **`QuestionCard.test.tsx`:**
    - "shows a pattern card as DSA · Spot the pattern, never its topic, until answered": the eyebrow text, and the answer topic appears only as an option button;
    - "shows the signal after a pattern answer".
  - **`PracticeView.test.tsx`:**
    - "offers the Spot the pattern drill once a pattern card is unlocked";
    - "hides it before".
- [ ] **Step 2: Run them to see them fail.** Run `timeout 300 pnpm vitest run apps/web/ui/practice`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The drill shuffles with `Math.random` when the button is pressed, and runs with `countNew: false`.
  - The index stays under 22 KB, and the size test checks it.
- [ ] **Step 4: Run them to see them pass.** Run the same command. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(practice): Spot the pattern cards and drill`.

### Task 4: PR 3's deferred minors

**Files:**
- Modify: `apps/web/ui/practice/LinuxTaskCard.tsx` and `LinuxTaskCard.test.tsx`
- Modify: `apps/web/ui/practice/ReviewSession.tsx`
- Modify: `apps/web/ui/practice/data.test.ts`

- [ ] **Step 1: Write the failing tests** in `LinuxTaskCard.test.tsx`:
  - "records only the command when a program asked a question": use a fake task whose check passes once the question is answered. If no lesson task allows that, test that `typed` drops the answer, using the ssh-keygen passphrase and then a solving command;
  - "Show the solution mid-command clears the unfinished line first": run `echo "where`, then Show it. Expect the prompt not to be `> ` and the input to hold the solution;
  - "Ctrl+L and Ctrl+D mark nothing";
  - "Start over at the > prompt gives a fresh prompt";
  - "a command typed inside an ssh session is checked on the server": use the remote-count task, with `ssh shop-server` and then `wc -l < ~/shop/data/customers.csv`.
- [ ] **Step 2: Run them to see them fail.** Run `timeout 300 pnpm vitest run apps/web/ui/practice/LinuxTaskCard.test.tsx`. Expected: the mid-command test FAILS. The others may already pass, since they pin current behaviour; ledger which ones.
- [ ] **Step 3: Implement.**
  - The card keeps `typed` only for `"more"`.
  - `giveUp` interrupts first when the shell is waiting.
  - `ReviewSession` gets an explicit `linux` branch and an exhaustive `never` check.
  - The 81s become counts from `linuxLessons`.
- [ ] **Step 4: Run them to see them pass.** Run `timeout 300 pnpm vitest run apps/web/ui/practice`, then typecheck. Expected: PASS.
- [ ] **Step 5: Commit.** `fix(practice): PR 3's Linux card leftovers`.

### Task 5: Smoke flow

**Files:**
- Modify: `apps/web/e2e/lesson_smoke.py` (`dsa_pattern_drill_flow`, registered after `sql_task_cards_phone`)

- [ ] **Step 1: Write the flow.**
  1. Open the four `spot` steps of one card's option lessons through their `#spot` links.
  2. On Practice, the Spot the pattern section appears.
  3. The drill's first card has the eyebrow `DSA · Spot the pattern` and four options.
  4. Picking the right one, known from the statement, shows "Right." and "The signal:".
  5. The link goes to that lesson's `#spot`.
- [ ] **Step 2: Run it.** Run `timeout 580 python3 /tmp/smk/run.py http://localhost:3123 dsa_pattern_drill_flow practice_flow`. Expected: both `ok`.
- [ ] **Step 3: Commit.** `test(e2e): the Spot the pattern drill`.

## Final checks (before the review package)

- Run `timeout 590 pnpm vitest run`, `pnpm -w run lint` and `pnpm typecheck`. Expected: exit 0.
- Run `(cd apps/web && timeout 590 pnpm build)` and `python3 /tmp/x/light.py`. Expected: exit 0, and the light pages are clean.
- Run the smoke flows `dsa_pattern_drill_flow`, `practice_flow`, `practice_phone_options`, `linux_task_cards_flow`, `linux_task_cards_phone` and a DSA lesson flow. Expected: all `ok`.
