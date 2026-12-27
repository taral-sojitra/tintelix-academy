# Practice, version 1 (on this device)

**Status:** approved by Taral on 2026-12-27 ("Next" to the device-only design). This spec covers the Practice section's first version and the order of the PRs that follow.

## Intent

The HLD gives Tintelix five sections: Learn, Practice, Design Lab, Components and Cheatsheets. Learn is complete: 213 lessons in 7 subjects. Practice is the part that brings a learner back so they keep what they learned. The HLD's success measure is "the share of learners who come back to Practice within 7 days".

The HLD (section 6) already describes Practice:
- a static question bank;
- answers marked in the browser for instant feedback;
- spaced review with FSRS, the scheduler Anki uses, in one TypeScript package that also runs on the device;
- mastery per topic;
- every prediction and task from Learn becoming a review card.

The HLD also says accounts arrive with Practice. Taral chose to ship Practice **on this device first**. Signing in and syncing across devices become a separate project, taken up when the AWS work starts.

## Goals

1. A working Practice tab: a Practice page with what's due, mastery per subject and topic, and the weakest topic.
2. Review sessions: one card at a time, marked at once, with the explanation and a link back to the lesson step it tests. Wrong answers come back sooner; right ones later (FSRS).
3. Cards from Learn: every prediction a learner answers in a SQL, API or Linux lesson becomes a card. Today 91 lesson steps have one: SQL 51, APIs 20, Linux 20.
4. A question bank of new questions tied to lesson steps, eventually 3 per lesson, in four types:
   - single choice;
   - trade-off call (a choice with each option explained);
   - napkin math (a number, accepted within 25%);
   - order the steps.
5. Home shows a "Due today" card once anything is due.
6. Everything is saved in this browser. There is nothing to sign up for.

## Non-goals (for version 1)

- Accounts, sign-in, syncing, or any server.
- The interactive question types (write the query, send the request, run the command). They come later and reuse the lessons' own engines (PGlite, the mock API, the simulated shell). Until then, lesson tasks don't become cards.
- The DSA question types (trace, spot the pattern, find the bug, guided solve). DSA predictions don't become cards in version 1, because each one depends on the paused animation frame it's asked on.
- Click-target and picture questions (find the bottleneck, debug the incident from a graph).
- Notes saved from Practice onto cheatsheets.
- Streaks, badges, leaderboards, or any reminder outside the site.

## Anti-goals (failures even if it works)

- A card that can't be answered without the lesson open. A prediction card must show the query, request or commands that its question is about.
- A question whose stated answer is wrong, or that disagrees with the lesson step it links to.
- A first visit that shows an empty, broken-looking page. An empty Practice page says plainly how cards arrive and offers the lessons.
- Losing a learner's review history when the site updates. The database upgrade keeps progress and prefs.
- Nagging: no pop-ups or prompts outside the Practice page and the Home card.

## Constraints

- **Static site.** Next.js 16 on Vercel; questions are built ahead of time like lessons.
- **Learner data lives in the existing IndexedDB store.** `@tintelix/store` keeps lesson progress and prefs today. Storage can be missing or blocked: every read then returns its empty value and every write does nothing, and Practice must still render (with a note that answers won't be kept).
- **The same lesson conventions apply:** plain British-leaning English, no em dashes, output formatting, Zod schemas, a content check that fails the build, test-first, unsigned commits, one PR at a time.
- **The LLD's attempt record shape is kept,** so syncing can be added later without a migration: `questionId, source (practice | task | predict), answer, correct, ms, at, synced`.

## Approaches considered

1. **On this device first (picked).** FSRS runs in the browser; attempts and card states go in IndexedDB; sign-in comes later.
   - For: ships now with no servers or cost decisions, and matches the HLD's own guest mode.
   - Against: a learner who switches devices starts again until syncing exists.
2. **Accounts with Practice, as the HLD planned.** A sign-in provider, a serverless API and a database on AWS, plus the browser work.
   - For: progress follows the learner.
   - Against: a project of its own, with decisions only Taral can make (provider, AWS account, cost). It would delay Practice.
3. **Review only, no question bank.** Just the cards from Learn.
   - Against: a learner who studied System Design, Networks or Microservices would find nothing to practise, since those lessons have no predictions.

## What the learner sees

### The Practice tab and page (`/practice`)

The top bar's Practice tab becomes a link and lights up on `/practice`.

```
Practice
┌──────────────────────────────────────────┐
│ Due today: 12 cards        [ Start review ] │
│ 3 new from lessons you've finished          │
└──────────────────────────────────────────┘
Weakest topic: Replication · 48%   [ Practise it ]

Mastery
System Design   62%  ▸   (opens to its topics: Caching 80%, Replication 48%, …)
SQL             71%  ▸
APIs            —    (no answers yet)
```

- **"Due today"** counts the cards whose review is due now or earlier, plus today's allowance of new cards. **Start review** begins a session of those cards. When nothing is due, the box says when the next card is due and offers **Practise anyway**, which draws the cards due soonest.
- **New cards** are bank questions from lessons the learner has opened, up to 10 a day, in lesson order. A prediction card is not new: it was answered in the lesson, so it enters review straight away.
- **Mastery** lists only subjects the learner has answered something in. A subject opens to its topics (one topic per lesson). Each topic shows its percentage and a **Practise** button for a session of that topic's cards, due or not.
- **Weakest topic** is the topic with the lowest mastery among those with at least 3 answers.
- **The empty page** (no cards yet) explains that answering a prediction in a lesson or opening a lesson with Practice questions fills it, and links to Learn.
- **Blocked storage** gives the same page, with a line saying answers won't be kept in this browser.

### A review session

- One card at a time, with a progress line ("4 of 12") and a way to end early.
- **The card shows:**
  - its subject and topic;
  - for a prediction card, the step's query, request or commands as a code block;
  - the question;
  - the answer controls for its type.
- **On answering:** the card is marked at once. It shows right or not quite, the correct answer, the explanation (and, for a trade-off call, why each option is or isn't right), and **Go to the lesson step**, which opens the lesson at that step. Then **Next**.
- **Marking:**
  - single choice and trade-off call: the right option;
  - napkin math: within 25% of the answer (`|given − answer| ≤ 0.25 × |answer|`);
  - order the steps: the exact order.
- **Scheduling:** a wrong answer is rated Again and a right one Good. FSRS sets the next due date. The learner never picks a rating.
- **The end screen** shows how many were right and when the next card is due, and links back to Practice.

### Home

When at least one card is due, Home shows a **Due today** card ("12 cards to review") linking to `/practice`. It is hidden when nothing is due, and when storage is blocked.

## Rules

- **Mastery per topic** is the HLD's definition: accuracy weighted towards recent answers, with a half-life of 14 days, and towards harder questions (weight = level: 1, 2 or 3). It is shown as a whole percentage. Subject mastery is the answer-weighted mean of its topics.
- **A card's identity:**
  - bank questions: `q:<question id>`;
  - prediction cards: `learn:<lesson id>/<step id>`.

  Renaming a question id or step id orphans its history, and the content check guards against duplicate ids.
- **Answering a lesson prediction** records an attempt (source `predict`) and creates or updates its card, whether or not the learner ever opens Practice. Re-answering the same prediction in the lesson after its first attempt counts as a review.
- **Daily new limit:** 10 a day per device, kept in prefs with the date.
- **Time:** cards are due by the device clock. "Today" ends at the device's local midnight.

## Content: the question bank

- Questions are TypeScript files validated by Zod, like lessons: `content/practice/<subject>/<lesson-slug>.ts`. *(Implementer's call: the HLD says YAML, but every other piece of content in the repo is TypeScript with Zod. This keeps one format and type checking.)*
- **A question's fields:**
  - `id` (unique, kebab-case);
  - `lesson` (lesson id);
  - `step` (step id the question tests);
  - `type` (`choice` | `tradeoff` | `number` | `order`);
  - `level` (1–3);
  - `prompt`;
  - per type:
    - `options` with `answer` and an overall `why` (choice);
    - options each with their own `why` (tradeoff);
    - `answer` plus an optional `unit`, and a `why` (number);
    - `items` in the correct order, and a `why` (order).
- **The content check fails the build when:**
  - a question links to a lesson or step that doesn't exist;
  - an id repeats;
  - a choice answer is out of range;
  - a trade-off option lacks its `why`;
  - an order question has fewer than 3 items;
  - a number answer is not finite and non-zero.
- Questions are written for the subjects as the lessons were: by module, checked against the lesson text and model. When a number question uses the lesson model's figure, its test asserts it.

## Data (in `@tintelix/store`, database version 2)

- **`attempts`**, auto-increment key, indexed by `questionId`: the LLD shape, with `synced: false` always in version 1.
- **`cards`**, keyed by `questionId`: the FSRS card state (due, stability, difficulty, elapsed and scheduled days, reps, lapses, state, last review), plus `subject` and `topic` for grouping.
- The upgrade from version 1 adds the two stores and keeps `progress` and `prefs`.
- FSRS comes from the open-source `ts-fsrs` library (MIT), pinned to version 5, because version 6 needs Node 24 and the project runs on Node 22. It sits inside a new `@tintelix/practice` package with the marking, mastery and session logic, so a future API can run the same code.

## The order of PRs

1. **PR 1: the Practice section.**
   - The store upgrade and the practice package (FSRS, marking, mastery).
   - The Practice page, review sessions and the Home card.
   - Prediction cards from the SQL, API and Linux walkthroughs.
   - The question schema and content check, with the first questions: System Design module 1 (four lessons, 3 each), which uses all four types.
2. **PRs 2 and on: the question bank, by subject and module,** starting with the rest of System Design, then Networks, Microservices, APIs, Linux, SQL and DSA concept questions.
3. **Then the interactive question types** (query, request, command), which turn lesson tasks into cards.
4. **Then the DSA question types.**
5. **Accounts and syncing** follow as a separate project, with their own design, when the AWS move starts.

## Left to the builder

The visual design within the existing site style, exact wording, the component structure, how `/practice` loads its data (it is client-only because the data lives in the browser), and the shape of the session state.
