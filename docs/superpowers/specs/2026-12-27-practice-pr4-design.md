# Practice PR 4: Computer Networks, seven case-study lesson slips, and PR 3's small issues

A short design under the Practice design (`2026-12-27-practice-design.md`) and PR 2's (`2026-12-27-practice-pr2-design.md`), whose rules for questions carry over unchanged. Taral approved this on 27 Dec 2026 ("Next").

## Intent

Computer Networks joins Practice: every one of its lessons gets questions. The PR also clears the lesson-text slips and small issues that PR 3's reviews found.

## Goals

1. **57 new questions:** 3 for each of Networks' 19 lessons, in modules Models, Addressing, Transport, Application, Moving packets and Performance.
   - The load-balancing lesson is also listed under Networks; its questions already exist under System Design.
   - PR 2's rules apply:
     - 3 different steps per lesson, each linked;
     - all four types in each module;
     - number answers matched to the lesson's model, each with a `trap`;
     - option length rules;
     - plain English, no em dashes.
   - The coverage test checks whole subjects. Both System Design and Networks must have every module covered.
   - The length test runs for every covered module.
2. **Seven case-study lesson slips:**
   - The rate limiter credits only GitHub with X-RateLimit headers.
   - Autocomplete names the prefix length its figures are for.
   - Email's yearly storage is shown before deduplication, with the saving where the lesson introduces it.
   - The key-value store says a sloppy quorum gives up the W + R > N promise while stand-ins hold writes.
   - Chat doesn't claim a phone must return to the same server; the session map records where it lands.
   - Unique IDs names the unused sign bit that makes 64.
   - Ride hailing's launch numbers scale trips as well as pings.
3. **PR 3's small issues:**
   - The maps readout and cheatsheet say "at least" like the step.
   - The rate limiter says no two requests get the same count.
   - The shuffle comments say "per question per day".
   - Three traps become real mistakes: email-bounces, clicks-twice, photos-celebrity.
   - The TopBar test tries Alt.

## Non-goals

Other subjects' questions, interactive question types, DSA types, accounts.

## Anti-goals

As PR 2: no question the lesson doesn't support, no margin that accepts the mistake tested, no question that disagrees with its linked step, no lesson content on Home or in the top bar.

## Approaches

- **One PR for all of Networks (chosen):** 57 questions, smaller than PR 2 and PR 3.
- Split by module: more PRs, each with the same fixed cost of checks and reviews.

## The how, as decided

- Questions live in `content/practice/networks/<slug>.ts`, registered after System Design's.
- The branch builds on `practice-pr3` (PR #175), which should merge first.
- A fresh content reviewer reads each lesson beside its questions before the whole-branch review.

## Calls left to the builder

- Each lesson slip is fixed in its step or model, with a test that pins the corrected wording or figure.
