# Practice, DSA question types PR 1: Spot the pattern

Step 4 of the Practice plan (`2026-12-27-practice-design.md`) adds the four DSA question types that the HLD's "DSA practice" section names and LLD §12 ("DSA questions in Practice") types: trace, pattern, bug and guided. They ship as four PRs, cheapest and most-used first:
1. Spot the pattern (this PR).
2. Trace.
3. Find the bug.
4. Guided solve.

Each later PR gets its own design. Taral approved this design on 30 Dec 2026 ("Next").

## Intent

Train the skill the DSA subject is built around: reading a problem and knowing which tool it needs. The HLD says: "the learner sees only the problem statement and picks the pattern. Wrong options are near misses, such as sliding window against two pointers, or greedy against DP". Lesson 23 has no LeetCode list because "the Spot the pattern drill in Practice covers lessons 2–22".

## Goals

1. **The statements.** There are 42, two for each of the pattern lessons 2–22 (Arrays and Big O to Greedy and intervals).
   - Each is a short problem in Tintelix's own words, not LeetCode's text.
   - Each has four options, all lesson topics: the right lesson and three near misses.
   - Each has one sentence on the signal that gives the pattern away.
2. **The card.** It shows the eyebrow "DSA · Spot the pattern", never the lesson's topic, which is the answer. It shows the statement, then the four topics as options, shuffled as bank options are.
   - Once answered, it shows "Right." or "Not quite: it's <topic>.", then "The signal: <sentence>".
   - It also shows "Go to the lesson step", which opens the right lesson's pattern card (its `spot` step).
3. **Mastery.** A pattern card counts towards its right lesson's topic. Knowing when to reach for a tool is part of knowing it.
4. **Unlocking.** A pattern card unlocks once the learner has reached the `spot` step of every lesson its options name. A card never asks about a pattern the learner hasn't met.
5. **No giveaways from position:**
   - New pattern cards take their place in the queue at lesson 23's `spot` step, not beside their own lesson's cards. Within that place they keep the bank's order, which never puts two cards with the same answer side by side.
   - A topic's own session ("Practise Two pointers") leaves pattern cards out, since there every card's answer would be that topic.
6. **The drill.** Practice gets a "Spot the pattern" section once at least one pattern card is unlocked. It reads: "N problem statements unlocked", with a "Practise spotting patterns" button.
   - The button starts a session of every unlocked pattern card, seen or new, in a fresh random order each time.
   - Like a topic session, the drill doesn't use the daily new-card limit.
7. **Build checks** in the bank's content test:
   - exactly 42 pattern questions, two per lesson 2–22;
   - the options are four different lessons from 2–22;
   - the right option is the question's own lesson;
   - the step is that lesson's `spot` step, and the level is 2;
   - the statement names no option's topic, and none of the words that give an option away (a keyword isn't a signal, as lesson 23 teaches);
   - no two neighbours in the bank share an answer.
8. **PR 3's five deferred minors:**
   - the Linux card records only the command when a program asks it a question, not the answers;
   - Show the solution mid-command clears the unfinished line first;
   - ReviewSession names the Linux card explicitly and checks that every subject is handled;
   - the tests count Linux tasks rather than saying 81;
   - new tests cover Ctrl+L and Ctrl+D marking nothing, starting over at the `>` prompt, and a command typed inside an ssh session.

## Non-goals

- Trace, Find the bug and Guided solve (PRs 2–4).
- Pattern statements for lessons 1, 23 and 24. Lesson 1 teaches the method; 23 and 24 use the patterns of 2–22.
- A pattern card's step link opening anywhere but its lesson's pattern card.

## Anti-goals

- **A statement with two right answers.** Where a near miss could also solve the problem well (union-find for counting islands, a hash map for anagrams, binary search for prefixes), it is not offered as an option.
- **A card that gives its answer away** by its eyebrow, its neighbours, its id or a keyword. Ids are neutral (`spot-01` to `spot-42`).
- **Home's inlined Practice index growing past 22 KB gzipped.**

## Approaches

- **A new `pattern` question type in the bank, drawn by QuestionCard (chosen).** It is a choice question with options that name lessons and a signal in place of a why. It reuses the bank's marking, scheduling, storage and mastery, and the LLD types it this way (`{ kind: "pattern"; statement; options; answer; signal; step }`).
- **Plain `choice` questions with topic names typed as options.** Rejected: the build couldn't check that options are real lessons or that the answer is the question's own lesson, and the eyebrow and queue position would still give the answer away.
- **A separate drill page outside the deck.** Rejected: mistakes wouldn't come back for review, and mastery wouldn't count them. The HLD puts the drill in Practice.

## The how, as decided

- **Schema:** `Question` gains `{ ...base, type: "pattern", options: string[4] (lesson ids), answer: int, signal: string }`, where `prompt` is the statement.
  - `checkQuestions` checks the answer's range as it does for choice.
  - `mark` treats it as choice.
- **Content:** the 42 questions live in `content/practice/dsa/patterns.ts` and join `practiceQuestions` after the DSA lessons' questions.
- **Practice data:**
  - `toSessionCard` swaps a pattern question's option ids for their topics.
  - `practiceIndex` gives each pattern entry the extra unlock steps (`also`, as `[lesson, at]` pairs) and sorts it at lesson 23's `spot` step.
  - `topicCards` leaves pattern cards out, and `loadPractice` adds `patternCards`.
- **QuestionCard** draws the pattern eyebrow and verdict. **PracticeView** draws the drill section.

## Left to the builder

The statements' wording within the rules above, the order of the bank, the drill section's place on the page, and the giveaway word list.
