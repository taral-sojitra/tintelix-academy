# Practice, DSA question types PR 2: Trace cards

PR 2 of 4 for the DSA question types (Spot the pattern shipped in #186). Taral approved the design on 30 Dec 2026 ("Next"). One part of it changed while building, as the ruling below says.

## Intent

Practise tracing: look at a paused moment of a real run and say what happens next. The HLD puts it as "traces an example while tracking the variables". The DSA lessons already ask this, as their 41 "Predict the next move" questions on paused frames. Each answer is checked by the build against a real run. Until now they never came back in Practice, because each needs its paused frame (Practice design, non-goals). This PR draws that frame in a card, so they come back as review cards. SQL, API and Linux predictions already work this way.

## Ruling: no "Which line runs next?" questions in this PR

The approved design also had 24 new "Which line runs next?" questions. Building them showed they can't be answered honestly from the runs as they stand:
- a run records a move only on lines marked with a site;
- loop headers are almost never marked (in 22 of 24 lessons none is);
- so the next recorded move often isn't the next line that runs. After `hi--` in two pointers, `while (lo < hi)` runs before the `if` the run lights next.

A learner who answered the loop header would be right, yet marked wrong.

Doing it properly means marking loop lines in every lesson's algorithm and listings, which changes every animation and shifts every prediction's pause. It could also mean asking multiple-choice questions a few moves ahead, written fresh. Either is a later PR's choice. This PR ships the rest of the approved design.

## Goals

1. **One DSA frame card.** It shows the lesson's structure picture paused on the prediction's frame, the move that led there (the frame's note), the question and its options. It also shows the code with the line that just ran lit, in the learner's language (TypeScript or Python), covered until they answer, as in the lesson ("Answer first: the code can give it away", with "Show the code").
   - Once answered, it shows "Right: <option>." or "Not quite: it's <option>.", then plays the next move. The picture moves on, the next line lights, and that move's note explains it. The verdict repeats that note ("Next move: …"), since on a phone the picture is off-screen by then.
   - Its options are shuffled by card and day, as bank options are: every DSA prediction lists its answer first. The lesson's own prediction card shuffles too, in a fixed order per question.
   - The line under the title names the preset only ("On 1, 3, 4, 6, 8, 11 → 10") until the learner answers, then the run as well: a run's name can name the tool the question asks for.
   - The card's own code (the card and the structure scene) loads only when a DSA card comes up. The lessons' algorithms and listings are already in the Practice page's main code, as all content is. If that code fails to load (offline, or a deploy replaced it), the card says so and offers "Skip this card", which marks nothing.
2. **DSA predictions come back.** Every DSA prediction but lesson 23's four is a Practice card (`learn:<lesson>/<step>`, level 1), created when it's first answered in its lesson, exactly as SQL, API and Linux predictions are. Lesson 23's ask which tool a problem needs while the stage already draws that tool (a map, a window, a heap), which tests nothing in review; the Spot the pattern drill covers that skill. That makes 37 cards.
   - Predictions already answered before this release are stored only as the lesson's pref (`dsa.predict.<lesson>`). Practice turns each one into its card once, from that first answer.
   - Practice's empty state says that a DSA prediction brings a card too.
3. **Home's Practice data gets slimmed.** The list of every card id, which repeats the new-card list, becomes the list of cards that are never new (the lesson predictions). That keeps room for PRs 3 and 4.
4. **PR 1's deferred minors:**
   - spot-11 asks its question;
   - the giveaway list marks prefixes explicitly, so "memo" no longer catches "memory", and it gains autocomplete, prerequisite, depend, island and top k;
   - the TypeScript/Python wording rule covers the pattern statements again;
   - the drill's "not offered" test uses a store whose overview shows;
   - the index test checks that no new-card entry carries `place`;
   - the two doc comments go back above their components.

## Non-goals

- "Which line runs next?", and any other new trace question (see the ruling).
- Find the bug and Guided solve (PRs 3 and 4).

## Anti-goals

- A card that pauses on a different frame from the lesson's, or whose answer differs from the lesson's.
- The code visible before answering, unless the learner asks to see it.
- Home's Practice data growing, or Home loading any DSA code.
- Sideways page scroll on a 390 px phone.

## Approaches

- **Bring back the lessons' own predictions on their frames (chosen).** The questions exist, are build-checked against real runs, and are the ones learners have answered. This matches how every other subject's predictions come back.
- **Write new trace questions on examples the lessons don't play.** Rejected for this PR: the honest form needs either marked loop lines or new multiple-choice content (see the ruling).

## The how, as decided

- **Content:** `learnCards` lists every DSA prediction. `dsaPredictionCard(id)` gives the step's lesson and slug, its title, its run (the step's run, else the lesson's first), its preset (the step's, else the first), the prediction's anchor, the question, the options and the answer.
- **Practice data:** `toSessionCard` gives such a card the content kind `dsa`. `isRight` compares the option. `practiceIndex().learn` replaces `cards`.
- **The lesson page:** `DsaLessonView` calls `recordPrediction` when a prediction is picked. `backfillDsaPredictions(store)` in `practice/record.ts` runs on Practice's load.
- **The card:** `DsaFrameCard` reuses `createStructureScene`, `CodePanel` and `trace`. `ReviewSession` loads it with `next/dynamic`, and the Practice page loads `dsa.css`.

## Left to the builder

The card's layout inside the Practice style, its phone CSS, and how long the next move takes to play.
