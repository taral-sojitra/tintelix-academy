# Practice PR 5: Microservices, and PR 4's leftovers

A short design under the Practice design (`2026-12-27-practice-design.md`) and PR 2's (`2026-12-27-practice-pr2-design.md`), whose rules for questions carry over unchanged. Taral approved this on 27 Dec 2026 ("Next").

## Intent

Microservices joins Practice: every lesson it teaches gets questions, so every lesson a learner can take can also be practised. The PR also clears the three minors PR 4's final review deferred.

## Goals

1. **45 new questions:** 3 for each of Microservices' 15 own lessons, in modules Foundations, Communication, Events, Deploying and Observability.
   - The four lessons shared with System Design (monolith vs microservices, API gateway, load balancing, retries and circuit breakers) already have questions, and they count in Microservices' modules.
   - PR 2's rules apply:
     - 3 different steps per lesson, each linked;
     - all four types in each module;
     - number answers matched to the lesson's model, each with a `trap`;
     - option length rules;
     - plain English, no em dashes.
   - New for number questions: the most likely slip, not just the trap, falls outside the 25% margin. Each Microservices number question lists its likely slips in the content test, which checks every one.
   - Microservices must have every module covered. Its questions come after Networks' in site order.
2. **A module made only of another subject's lessons** (Resilience, which holds only the shared retries lesson) still needs 3 questions per lesson. It is exempt from the type rule and the option-length rules, which its lessons' home subject already checks.
3. **PR 4's leftovers:**
   - Moving packets gets an order question of its own: NAT's trip out and back replaces a NAT choice question.
   - The autocomplete it-breaks step says fewer letters are far worse, which holds at every slider position.
   - HTTP/1.1 says "the other connections" instead of "the other 5".

## Non-goals

Other subjects' questions, new question types, a fourth question on any lesson.

## Anti-goals

As PR 2: no question the lesson doesn't support, no margin that accepts the mistake tested, no question that disagrees with its linked step, no lesson content on Home or in the top bar.

## Approaches

- **Resilience exempt from the type rule (chosen):** the rule stays meaningful for modules with lessons of their own; the shared lesson keeps 3 questions.
- A fourth question on the retries lesson: breaks "3 per lesson" for one lesson, and puts a Microservices concern in a System Design file.
- **One PR for all of Microservices (chosen):** 45 questions, the same fixed cost of checks and reviews as before.

## The how, as decided

- Questions live in `content/practice/microservices/<slug>.ts`, registered after Networks'. Lesson ids are `ms-<slug>`.
- The branch builds on `practice-pr4` (PR #176), which should merge first.
- A fresh content reviewer reads each lesson beside its questions before the whole-branch review.

## Calls left to the builder

- Which NAT choice question the order question replaces, as long as NAT keeps 3 different steps.
- Any lesson slip the content check finds is fixed in its step or model, with a test that pins it.
