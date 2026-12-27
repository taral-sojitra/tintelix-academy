# Practice PR 4 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add 57 Practice questions for Computer Networks, fix seven case-study lesson slips and PR 3's small issues.

**Architecture:** Questions are TypeScript content files in `content/practice/networks/`, checked by `checkQuestions` and the content tests. The coverage and length tests move from a System Design module list to a per-subject list. Lesson slips are step or model edits, each with a test.

**Tech Stack:** TypeScript, Zod, Next.js 16, React 19, Vitest, Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-27-practice-pr4-design.md`

## Global Constraints

- 3 questions per Networks lesson on 3 different steps; all four types in each module.
- Number answers match the lesson model; every number question has a `trap` outside the 25% margin that is a mistake a learner would make.
- Option length rules hold in every covered module.
- Plain English, no em dashes. Home and the top bar load no lesson content.
- Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`. Commits are unsigned.

## Review Focus

1. **Subnet and address arithmetic** where a learner's off-by-one or wrong prefix lands inside 25% of the answer. Checked by the trap rule and the content-check pass.
2. **A Networks module that includes the cross-listed load-balancing lesson** still passes coverage and length checks. Tested by the subject-wide coverage test in Task 1.
3. **A lesson slip fix that changes a figure** other steps, readouts, cheatsheets or smoke flows quote. Tested by each lesson's model test and smoke flow in Task 2.
4. **New questions arrive in site order:** System Design, then Networks. Tested in Task 1 with a Networks question.
5. **A question whose answer the lesson doesn't support.** Checked by the content-check pass in Task 6.

---

### Task 1: Subject-wide coverage, and PR 3's small issues

**Files:**
- `content/practice/practice.content.test.ts`
- `apps/web/ui/practice/{QuestionCard.tsx,QuestionCard.test.tsx,data.test.ts}`
- `apps/web/ui/TopBar.test.tsx`
- `content/system-design/maps-navigation/{lesson,cheatsheet}.ts`, plus its model test
- `content/system-design/distributed-rate-limiter/steps.ts`
- `content/practice/system-design/{distributed-rate-limiter,email-service,click-aggregation,photo-feed}.ts`

- [ ] **Step 1: Write the failing tests.**
  - `COVERED` becomes `{ "system-design": [13 titles], networks: [] }`. The coverage, length and longest tests loop over it.
  - A subject whose list is complete must name every module. System Design's is.
  - Traps: `email-bounces` is 3,000 (5 in 1,000 read as 0.6%, not 6%), `clicks-twice` is 400 (5% instead of 0.5%), and `photos-celebrity` is 4,000 (80 million ÷ 20,000). Assert those values.
  - The maps readout and cheatsheet contain "at least".
  - The rate-limiter step contains "no two requests get the same count".
  - TopBar: `altKey` dispatches nothing.
- [ ] **Step 2: Run** `pnpm vitest run content apps/web/ui`. Expected: FAIL on the new assertions.
- [ ] **Step 3: Implement.** Make the text and trap edits, and update the shuffle comments in `QuestionCard.tsx` and its test.
- [ ] **Step 4: Run** the same command, then lint and typecheck. Expected: PASS.
- [ ] **Step 5: Commit** `fix: PR 3's small issues; coverage checked per subject`

### Task 2: Seven case-study lesson slips

**Files:** the steps and model tests (and model, where a figure changes) of `distributed-rate-limiter`, `search-autocomplete`, `email-service`, `key-value-store`, `chat-app`, `unique-ids` and `ride-hailing`.

- [ ] **Step 1: Write the failing tests**, one per lesson model test:
  - rate limiter: the wrap-up names GitHub and not Stripe;
  - autocomplete: the it-breaks text names `{prefixLen}`;
  - email: the ask's yearly figure is before deduplication, and the shard step gives the saving;
  - key-value store: hinted-handoff says W + R > N no longer holds while stand-ins hold writes;
  - chat: the sockets step doesn't contain "must send a phone back to the same server";
  - unique IDs: the step names the sign bit;
  - ride hailing: at launch, trip writes scale by the launch share too.
- [ ] **Step 2: Run** those lessons' tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the lessons' tests plus `apps/web/ui/lesson`, then the smoke flows `limiter_flow`, `autocomplete_flow`, `email_flow`, `kv_flow`, `chat_flow`, `ids_flow` and `ride_flow`, or whatever exists for those lessons. Expected: PASS.
- [ ] **Step 5: Commit** `fix(content): seven slips in the System Design case studies`

### Task 3: Networks modules 1 and 2, Models and Addressing (6 lessons, 18 questions)

**Files:**
- Create: `content/practice/networks/{osi-model,tcp-ip-model,ip-addressing,subnetting,arp,dhcp}.ts`
- Modify: `content/practice/index.ts`, the content test (`COVERED.networks` gains the two titles)

The steps are the same as PR 3's content tasks:
1. Write the RED coverage test.
2. Write the questions from the rendered lessons.
3. Run the tests GREEN.
4. Commit `feat(content): Practice questions for Networks modules 1 and 2`.

Also add a `data.test.ts` assertion that a Networks question comes after every System Design question in `practiceIndex()`.

### Task 4: Networks modules 3 and 4, Transport and Application (6 lessons, 18 questions)

The files are `tcp-vs-udp`, `handshake`, `ports-sockets`, `dns`, `http` and `tls`. Same shape as Task 3. Commit `feat(content): Practice questions for Networks modules 3 and 4`.

### Task 5: Networks modules 5 and 6, Moving packets and Performance (7 lessons, 21 questions)

The files are `switches-routers`, `routing`, `nat`, `firewalls`, `proxies-vpns`, `latency` and `bandwidth`. Same shape. Once `COVERED.networks` names all 6 modules, the completeness check applies. Commit `feat(content): Practice questions for Networks modules 5 and 6`.

### Task 6: Content check, smoke and checks

- [ ] **Step 1:** Run the content-check pass with a fresh reviewer, then fix what it finds.
- [ ] **Step 2: Run the checks.**
  - full vitest
  - lint
  - typecheck
  - `next build`
  - dev server, then `practice_flow`, `practice_phone_options`, `light_pages_skip_engine`, `home_start_here`, and `net_flow` or the Networks lesson flows that exist
  - screenshots of a Networks card at 1440×900 and 390×844

  Expected: all clean.
- [ ] **Step 3: Commit** the fixes: `fix(content): content-check findings for Networks`
