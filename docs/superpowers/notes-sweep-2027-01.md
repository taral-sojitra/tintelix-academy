# Notes sweep, January 2027

Every review note left over from past PRs, checked against the site on 1 January 2027 (audit item 5).
The 34 Linux notes (N001–N034) belong to audit item 6 and aren't covered here.

- Fixed already: 65
- Fixed in this PR: 14
- Left: 68
- Your call: none. N153 was going to be one, but a shared link with your parts in other positions already asks before it moves your boxes. Say if you'd rather it opened straight away.

## Found while sweeping, for audit item 6

- Linux cheatsheet pages end with the SQL footer ("Every query in this lesson runs … in a real Postgres").

## Microservices

| Note | What it said | Status | Why |
|---|---|---|---|
| N035 | steps 1–2 of the database lesson draw faint Orders–Shipping wires for the API call and event that only start at steps 3–4 | Fixed already | The faint wires now start at the steps that use them (3 and 4). |
| N036 | the changes and contexts widgets recompute deploys, crossing counts and fields instead of reading the model's outputs (they agree today; a change to LAYERS… | Left | Code only: the widgets agree with the model today. |
| N037 | the visible-flow content test restates the board's rule (from ?? users, no fail.at) instead of sharing it, so it could drift from board.ts | Left | Test tidying. |
| N038 | nits — layerCoordinated is unused; the Microservices imports sit inside the Linux block in content/index.ts; at 0% crossing the wrong-lines step still says… | Fixed already | The wrong-lines step now says only checkouts that touch a split rule call Payments. The code nits are left. |
| N039 | typed numbers instead of outputs remain in lesson 4's tiles ("0" orders lost, "2"/"3" services), lesson 5's "5-byte frame" and the wire widget's "plus 5… | Left | The numbers still typed count boxes on the board (1 database, 2 databases, 0 calls to Orders), which no slider changes; the rest read outputs. |
| N040 | the chain widget recomputes total > timeout instead of reading timeoutPct | Left | Code only: the widgets agree with the model today. |
| N041 | the wire widget's JSON body and frame are literals that one test edit could let drift from the model (see the corrected ruling) | Left | Code only: the widgets agree with the model today. |
| N042 | nits — the service-registry component's 90 s is Eureka's minimum (eviction runs every 60 s; self-preservation can pause it); two !important rules in… | Fixed already | The card now says the 90 s lease, the 60 s sweep and about 3 min in practice. |
| N043 | duplicate animation ignores the dupPct slider (fixed weight 0.5); tiles and copy do change. | Fixed already | The duplicate dots follow the slider (dupWeight). |
| N044 | lesson 9 step 5 doesn't name whose consumer group (Analytics') the consumers belong to. | Fixed already | Step 5 names Analytics' group. |
| N045 | "RabbitMQ deletes on ack" holds for classic and quorum queues; RabbitMQ Streams (3.9+) keep a replayable log — not mentioned. | Fixed already | Step 6 mentions RabbitMQ Streams. |
| N046 | lesson 9 step 1 "route by key, by pattern or to everyone, which suits work queues and per-message retries" — routing isn't what suits retries. | Fixed already | Step 1 now gives redelivery as the reason it suits retries. |
| N047 | lesson 10's commit message lacks the feat(microservices): prefix. | Left | A past commit message; history isn't rewritten. |
| N048 | leftover names from the rename (LEDGER, ledgerStage, .tx-ms-led-*); outputs refundsPerMin, sagaSteps, undoSteps, ordersPerDay are never shown. | Left | Code names and unused outputs; learners never see them. |
| N049 | the singular guard tests one slider at a time, not combinations (the reviewer's all-combinations scratch run found none). | Left | Test coverage; the all-combinations sweeps found nothing. |
| N050 | the slider-end guard doesn't render widgets or carry values between steps (the reviewer's all-combinations sweep found only the "not 240" line, now fixed). | Left | Test coverage; the all-combinations sweeps found nothing. |
| N051 | the faint unused Stock→Payments wire crosses Stock v2's proxy from step 5 on (ruled in Task 3). | Fixed already | The faint wire is drawn only on the step that uses it. |
| N052 | the error-rate chart in lesson 18 still has no y-axis scale (the caption now names the dashed line and red bars) | Fixed already | The chart has its scale (10% and 0%). |
| N053 | the schema accepts faint.from > faint.to silently (the window never opens) | Left | An authoring check; no lesson has the window backwards. |
| N054 | the wire widget's three "Stock n" rows are typed, while its caption reads stockInstances | Left | Stock instances are fixed at 3, so the three rows always match the caption. |

## Site-wide wording

| Note | What it said | Status | Why |
|---|---|---|---|
| N055 | nothing stops {x:one\|many} on an output with a unit (…Ms, …Pct), where it would always pick "many" | Left | Authoring and test tooling. |
| N056 | small wording at 1 — queueing "With 1 worker… each is 90% busy", scaling "1 server does only 1× the work of one", subnetting "1 subnet of 256 addresses, 254… | Fixed in this PR | Queueing says "it is" for one worker; scaling drops "only" at one server; subnetting says "in it" for one subnet. |
| N057 | file-sync "about {n} {chunk\|chunks} change" keeps its verb outside the choice (changedChunks is not a slider, so it can't reach 1 today) | Left | The number can't reach 1 today. |
| N058 | the stage check reads one settled frame (3 s); text that appears only in some animation phases is not swept | Left | Authoring and test tooling. |

## Practice

| Note | What it said | Status | Why |
|---|---|---|---|
| N059 | new questions follow file order, not lesson then step order (queueing's step-2 question comes before its step-1 one). | Fixed already | Checked against today's Practice. |
| N060 | on a daylight-saving change, ts-fsrs's 24-hour days can bring a card back the same day (e.g. 00:30 on 1 Nov in New York); clamp due to the next midnight. | Fixed already | Checked against today's Practice. |
| N061 | the end screen doesn't say when the next card is due, as the spec asks. | Fixed already | Checked against today's Practice. |
| N062 | stored cards whose content is gone still count in Next card and mastery, so a topic's Practise button could open an empty session. | Fixed already | Checked against today's Practice. |
| N063 | the session view has no heading, focus drops on End session, and the top bar's Practice tab doesn't leave a session. | Fixed already | Checked against today's Practice. |
| N064 | every topic's button is named just "Practise", and the number box's label leaves out its unit. | Fixed already | Checked against today's Practice. |
| N065 | the DST test restores process.env.TZ to the string "undefined" when TZ was unset, so the rest of that file runs in UTC on such machines; delete the variable… | Fixed already | Checked against today's Practice. |
| N066 | nextCardText's "tomorrow" and date forms, and the Practice page's "Nothing due today / Next card" line, have no test. | Left | Test coverage or test names. |
| N067 | some number-box labels read oddly to a screen reader ("Your answer, in a second", "in s", "in orders a second"). | Fixed already | Checked against today's Practice. |
| N068 | Ctrl/Cmd-click on the top bar's Practice tab also closes the session in the current tab. | Fixed already | Checked against today's Practice. |
| N069 | cdn-round-trips' answer includes 20 ms of server time the prompt doesn't give (768 is still marked right), and its why rounds 191.8 ms to 192. | Fixed already | Checked against today's Practice. |
| N070 | the shuffle is fixed per question, so the right answer's position repeats at every review of that question. | Fixed already | Checked against today's Practice. |
| N071 | due.ts still says the index is "in bank order", and data.ts's local entries list once shadowed a module-level name (renamed in the fix pass). | Left | Code comments. |
| N072 | the maps readout and cheatsheet still give the trip-wide-circle figure without "at least", and the step doesn't say why the real search is bigger. | Fixed already | Checked against today's Practice. |
| N073 | the rate-limiter step and question say "each gateway gets its own count back"; it's each request ("no two requests get the same count"). | Fixed already | Checked against today's Practice. |
| N074 | comments in QuestionCard.tsx and its test still describe the shuffle as fixed per question; it's per question per day. | Left | Code comments. |
| N075 | some traps aren't mistakes a learner would make (email-bounces 6,000, clicks-twice 4,000, photos-celebrity 4). | Fixed already | Checked against today's Practice. |
| N076 | the TopBar test doesn't try altKey, though the code handles it. | Left | Test coverage or test names. |
| N077 | Moving packets' only order question is the shared load-balancing one; its 15 Networks questions are choice, number and tradeoff. | Left | New question types belong with the content work (audit item 6). |
| N078 | search-autocomplete it-breaks reads "a 1-letter prefix ... one letter is far worse" with the slider at 1; "fewer letters are far worse" would fit every… | Fixed already | Checked against today's Practice. |
| N079 | http1 step hard-codes "the other 5 connections"; right at the step's fixed default, off only if a learner changes files on the HTTPS step (it says 2 round… | Fixed already | The step says "the other connections" now, without a number. |
| N080 | the slip test accepts an empty slip list (toBeDefined); add a length check. | Left | Test coverage or test names. |
| N081 | "own lessons" keys on !l.home, not "home is another subject"; a stub with home set to its own subject would be exempted (none exists). | Left | Code only; no lesson hits the case. |
| N082 | the "a before a live number" scan is case-sensitive and skips tiles and readouts; four fixed-value spots escape it (saga cheatsheet "A {outageMin}-min",… | Left | All four spots read fine today. |
| N083 | saga-who-runs-it links to orchestrator; linking to choreography would offer it once both sides are taught. | Fixed already | The question links to the choreography step. |
| N084 | the "not a repeat" test catches word-for-word copies only; rename it or add a word-overlap check. | Left | Test coverage or test names. |
| N085 | saveWalkStep builds its record field by field; start it with ...prev so a field added later survives. | Fixed already | The record starts from what was saved before. |
| N086 | data.ts still keys own lessons on !l.home, and WALK_SUBJECTS sits between practiceIndex's doc comment and the function. | Left | Code only; no lesson hits the case. |
| N087 | Replay pressed in the same instant the last move is drawn jumps to move 1 and stays paused (pre-existing; one more press recovers). | Fixed already | A replay pressed as the last move lands now plays (play requests are counted). |
| N088 | the APIs and Linux saved-place fix relies on setSolved being queued first, uncommented; reading refs in render/updaters would trip a future React Compiler… | Left | Code comments. |
| N089 | the two saved-place race tests wait a fixed five microtasks; an extra await before setCurrent would make them pass without the race. | Left | Test coverage or test names. |
| N090 | the word-for-word check lists APIs and Linux by hand; add sqlLessons with the SQL questions. | Left | Test coverage or test names. |
| N091 | pipe-count's prompt states the 10 that grep -c prints, so it mainly tests the 48 trap. | Left | The 10 is needed to work out the answer; the question is about what wc counts. |
| N092 | the figure rule trusts expect.read without checking the step has a meter scene; every read step has one today, and the next PR's index lessons lean on read. | Left | Every read step has a meter today. |
| N093 | hav-dupes's options query customers, whose email is UNIQUE, while its prompt imagines a table with no such rule. | Fixed already | The question uses an accounts table with no unique rule. |
| N094 | no test pins that a learner who hasn't acted on the APIs page still jumps to their first unsolved task when saved progress loads (the reviewer checked it by… | Left | Test coverage or test names. |
| N095 | a stray comment '// Every order, the long way.' left in SLIPS after vw-worth-it's row went. | Left | Code comments. |
| N096 | the TRUNCATE step's body says 'at once' in two sentences running. | Fixed already | The step says "at once" once. |
| N097 | del-gone (a DELETE matching nothing) rests on its why and WHERE's meaning; no walkthrough step shows a 0-row DELETE. | Fixed already | The DELETE step now says a WHERE that matches nothing removes 0 rows, with no error. |
| N098 | ins-select-rows' slip list repeats the trap 6 and leaves out 2 (both outside the margin, so no learner effect). | Left | Both numbers sit outside the margin, so no learner sees the difference. |
| N099 | dij-not-bfs's why quotes 0 → 2 → 1 taking 5 minutes, which step 3's prediction ('Place 1, at 5 minutes') asks; the lesson's step 1 already states it. | Left | Step 1 of the lesson states the same fact. |
| N100 | on the SQL page, a Run pressed before saved progress lands is queued before acted is set, so the learner can still be moved; the window is a local read, a… | Left | A window of a few milliseconds while a local read finishes. |
| N101 | no test checks which starter the SQL stage replays at load (the kept task's when the learner acted, the first unsolved one's otherwise). | Left | Test coverage or test names. |

## Practice tasks

| Note | What it said | Status | Why |
|---|---|---|---|
| N102 | the status line keeps saying the database couldn't start while a retrying run is under way, and a run pressed during first boot doesn't say it will run when… | Fixed already | The status line says the query will run when Postgres is ready. |
| N103 | Home's inlined Practice index grew from about 11.6 KB to 28 KB gzipped; 'questions' is now only read by tests and 'tasks' can be derived from 'fresh', which… | Left | A size budget holds Home's Practice index at 22 KB; trimming further is speed work. |
| N104 | Show the solution sits beside Show hint and marks the card wrong at once, with no confirm. | Fixed already | Show the solution asks first. |
| N105 | Practice's empty state doesn't mention that solved SQL tasks become cards; the new describe blocks in data.test.ts and ReviewSession.test.tsx sit inside the… | Fixed already | The empty state mentions solved tasks. |
| N106 | data.test.ts's size test is named "smaller than PR 1's 28 KB" but bounds at 22,000 B; the name should say 22 KB and why (headroom for Linux's tasks) | Left | Test coverage or test names. |
| N107 | answers to a program's questions go into the recorded answer (a secret passphrase would be stored in clear if a future task were solved through one;… | Left | Can't happen today: no task is solved through a program's question. |
| N108 | Show it while a command is unfinished (open quote) puts the solution at the > prompt, where Enter adds it to the open string; the card is already marked and… | Fixed already | Show it interrupts an unfinished command first. |
| N109 | ReviewSession's subject switch ends in a catch-all (task ? LinuxTaskCard) — test subject === "linux" with an exhaustive never check | Left | Code only; no lesson hits the case. |
| N110 | 81 is hard-coded in data.test.ts and LinuxTaskCard.test.tsx — count from linuxLessons | Fixed already | The counts come from the lessons. |
| N111 | no tests for Ctrl+L / Ctrl+D marking nothing, Start over at the > prompt or with the pager open, or a command typed inside an ssh session (the reviewer's… | Left | Test coverage or test names. |

## Practice: DSA

| Note | What it said | Status | Why |
|---|---|---|---|
| N112 | spot-11 states a situation but asks no question ("Each time a doctor is free, say who goes in.") | Fixed in this PR | spot-11 now asks to find the most urgent of thousands waiting, rather than restating its first sentence. |
| N113 | the giveaway matcher matches word starts, so "memo" also catches "memory" (no DP option can sit beside "no extra memory") and "recurs" catches "recurring";… | Left | Authoring checks for question writers; learners see nothing. |
| N114 | the TypeScript/Python readability rule no longer runs over pattern questions (they pass it today) | Left | Test coverage and test harness. |
| N115 | PracticeView's "isn't offered before…" test uses an empty store, where the overview is hidden anyway; the index test doesn't assert that no fresh entry… | Left | Test coverage and test harness. |
| N116 | the doc comments of PracticeView and ReviewSession now sit above the new shuffled() and unhandled() helpers | Left | Code comments. |
| N117 | Home's index is 21.0 of 22 KB; also could store option lesson indexes only (the step is always spot) before PRs 2–4 add more | Left | A size budget holds Home's Practice index at 22 KB; trimming further is speed work. |
| N118 | backfill isn't safe when two loads overlap (StrictMode dev, two tabs on first load) — a duplicate attempt is possible | Fixed already | Checked against today's cards. |
| N119 | an out-of-range pref number becomes a wrong attempt; no junk-pref test | Fixed already | Checked against today's cards. |
| N120 | a junk dsa.lang pref would crash the card; it reads getStore() not the session's store | Fixed already | Checked against today's cards. |
| N121 | "Show the code" doesn't scroll to the lit line (CodePanel's scroll ignores covered; same in the lesson) | Fixed already | Checked against today's cards. |
| N122 | "Loading the run…" isn't announced (no role=status) | Fixed already | Checked against today's cards. |
| N123 | the stage is framed twice on the card (~26 px lost on a phone) | Fixed already | The card's box only scrolls; the scene draws the one frame. |
| N124 | paused-frame notes that give the answer away: bst/search, backtracking/backtrack (same in the lesson) | Fixed already | The paused notes state the comparison, not the way to go. |
| N125 | giveaway list — duplicated doc comment, bare "memo" and "recurse" no longer caught | Left | Authoring checks for question writers; learners see nothing. |
| N126 | the stage chunk is the whole @tintelix/stage index (~290 KB); a subpath import would shrink it (spec wording corrected) | Left | Chunk sizes; speed work. |
| N127 | the two pointers prompt says "two different numbers" where the code means two positions | Fixed already | The prompt says "different positions". |
| N128 | two pointers' first bad frame still boxes the last pair compared, with nothing marked bad | Fixed already | The bad frame marks the one cell under both pointers. |
| N129 | dp-tables run note can read "1 ways from above" | Fixed already | The run note reads "N from above", no "ways". |
| N130 | the fix block doesn't wrap, so on a phone the changed part of a long line can sit off to the right (it scrolls) | Fixed already | The fix block wraps. |
| N131 | no failed-load test for the bug card; the "doesn't quote the change" check covers prompts, not whys | Left | Test coverage and test harness. |
| N132 | some preset labels don't show their values ("15 nodes · 13", "2 … 91, find 23", "4 × 5, three islands", "8 computers", "car, card, care… · car") | Fixed already | The labels show their values. |
| N133 | the buggy algorithms (~18 KB gzipped) ride in the shared content chunk every lesson page loads | Fixed already | Fixed by the lesson split (#198): lesson pages no longer load the whole course. |
| N134 | Python order harness — an alarm inside except/finally can crash it, and spawnSync's 300 s limit outlasts the test's 120 s | Left | Test coverage and test harness. |
| N135 | the Python half of the order check skips silently without python3, even with REQUIRE_PYTHON set | Left | Test coverage and test harness. |
| N136 | the tracer now sits in Practice's main chunk, since the card's answers are worked out when it's resolved | Left | Chunk sizes; speed work. |
| N137 | strings, stacks and BSTs have true/false-only edge and test options | Left | Yes-or-no problems have only two answers to offer. |

## Design Lab

| Note | What it said | Status | Why |
|---|---|---|---|
| N138 | box text ("Not on the path…", "primary 6% · replicas 60% busy") runs 4–6 px past the box's bottom edge | Fixed already | Measured on every Lab page and a crowded shared design: text stays inside each box; long lines are cut with an ellipsis, the full text is in the box's label. |
| N139 | `normalise` accepts a part whose id isn't its kind; only a tampered save today, but PR 3's share links will load untrusted designs | Fixed already | A part whose id isn't its kind makes the save unreadable. |
| N140 | "Requests need app servers to run your code." can't show, because the balancer message catches that case first | Fixed already | That message is gone. |
| N141 | moving boxes alone marks a challenge "In progress" while Start over stays disabled; Start over doesn't clear a drag's refusal message; a drag writes to… | Fixed already | Start over counts positions, clears the message, a drag saves once on release, and the link handle is 26 px on a phone. |
| N142 | `Results` still takes a `challenge` prop it no longer uses | Left | Code only. |
| N143 | `nameOf` in goals.ts repeats `partName` in Results.tsx, and the shard maximum of 8 is written in three places | Left | Code only. |
| N144 | the load-merge path schedules a save from inside a state updater (idempotent, but fragile) | Left | Code only. |
| N145 | the one-cache-machine-down test checks the outcome but doesn't pin the 45% hit rate | Left | Test coverage. |
| N146 | a PR 1 save with a box near the right edge is moved 20 px left by the wider boxes and may overlap its neighbour | Left | Only saves from before the boxes widened, nudged 20 px; nothing new can get there. |
| N147 | normalise puts a missing partner back without its link from the app servers (bad data only; the design then says checkouts need it) | Fixed already | A put-back partner comes linked. |
| N148 | with the breaker off, checkout dots stop at the partner and never reach the database (cosmetic; that design is overloaded) | Fixed already | Partner calls are drawn as their own dots; checkouts go on to the database. |
| N149 | workers that fall behind show red "turned away" dots, though the text says emails pile up in the queue | Fixed already | Backed-up emails are amber dots waiting at the queue. |
| N150 | goals.ts prints busy without a thousands comma while boxes and Results use one (unreachable: workers peak at 250%) | Left | Can't be reached: workers peak at 250%. |
| N151 | formatting — LabIndex list children still indented for the removed fragment; a split else/if in lab.content.test.ts's helper | Left | Formatting nits. |
| N152 | traffic compared as a JSON string, so extras switched on in another order can ask about an identical design | Fixed already | Traffic is compared in a fixed order. |
| N153 | a link with the same parts and links but other positions opens without asking and moves the learner's boxes (sameDesign ignores positions) — owner call | Fixed already | A link with the same parts in other positions now asks first (positions are compared). Say if you'd rather it opened straight away. |
| N154 | a link or save with partner traffic but no partner part gets a partner without the app → partner link | Fixed already | The partner comes back linked. |
| N155 | shard counts 0 or 9 in a link make it "can't be read" while other numbers are clamped | Fixed already | 0 shards reads as 1 and 9 as 8. |
| N156 | a link altered by a chat app (%7E for ~, a trailing full stop) can't be read | Fixed already | Links are decoded, and trailing punctuation is dropped. |
| N157 | with writes at 0 and emails on, the line says "Every email is sent (0 a second)" | Fixed already | With no writes there are no emails, so the line doesn't show. |
| N158 | an edit made before the save has loaded (a tap during page start-up on a slow phone) replaces the saved design without a question | Fixed already | Nothing can be changed until the save has loaded. |
| N159 | an old localStorage stash left by a back-forward cache visit can win over newer saves on the next full load | Fixed already | Coming back from the back-forward cache drops the kept copy. |
| N160 | a leftover JSDoc block on useDots, and the "Link copied" timer isn't cleared on unmount | Fixed already | The timer is cleared; the leftover comment is left. |
| N161 | no test that a pointer drag writes the save once, on release | Left | Test coverage. |
| N162 | a restored partner whose link was already in a hand-edited link or corrupt save loses that link (normalise toggles it instead of making sure it's there) | Fixed in this PR | The repair makes sure the link is there instead of toggling it. |
| N163 | free build's `edited` flag is now dead code | Left | Code only. |
| N164 | the challenge page's Start over has no load guard of its own (inert covers it) | Left | The editor is inert until loaded, which covers it. |
| N165 | the model's add() keeps an unused dots option | Left | Code only. |
| N166 | the store reports a failed write as done, so a failed write also drops the kept copy | Left | Only when browser storage fails, which the store never reports today. |
| N167 | if loading a save ever failed outright the editor would stay inert (the store never fails today) | Left | Only when browser storage fails, which the store never reports today. |
| N168 | "#V1~…" (capital V) is now read as a broken link rather than left alone | Left | The site never makes a capital-V link. |
| N169 | nits — free build's wrapper contents not re-indented, trailing blank lines in four test files, a 600 ms real wait in one test | Left | Formatting nits. |

## Site search

| Note | What it said | Status | Why |
|---|---|---|---|
| N170 | Ctrl/Cmd-click on a result opens it in a new tab but also closes the window here; a result for the page you're on closes the window with focus on the page | Fixed in this PR | Ctrl/Cmd/Shift/Alt-click leaves the window open; a result for this page closes it with focus back on Search. |
| N171 | / doesn't open search while focus is on a slider, checkbox or radio button | Fixed in this PR | "/" opens search from sliders, checkboxes and radio buttons. |
| N172 | a keydown with no key (Chrome autofill) makes the shortcut listener throw in the console; Ctrl+K is taken on a Mac too, where it's a text-field shortcut… | Fixed in this PR | A keydown with no key is ignored; on a Mac, Ctrl+K in a text field is left to the field. |
| N173 | cheatsheet lines with literal braces ({id}, {begin}) show "…" in snippets; DSA lessons' {slowSteps}-style numbers aren't filled | Fixed in this PR | Literal braces stay as the page shows them; DSA numbers are filled. |
| N174 | the DSA cheatsheet's pattern card, runs and questions, and the SQL/API syntax card and "Watch out", aren't indexed | Fixed in this PR | The DSA card, time and space, questions, and the SQL/API/Linux syntax and Watch out are searchable. |
| N175 | summaries over 130 characters are cut with "…" in snippets; the spec says a summary snippet shows the whole summary | Fixed in this PR | Summaries are shown whole. |
| N176 | a pasted query with decomposed accents splits words and can find nothing | Fixed in this PR | Decomposed accents stay in the word. |
| N177 | Enter while an IME is composing opens the active result | Fixed in this PR | Enter while an input method composes does nothing. |
| N178 | result links prefetch their pages as they appear, which costs data on a phone while typing | Fixed in this PR | Result links don't prefetch. |
| N179 | a long unbroken query in "No results for …" is clipped at 390 px and read out in full | Fixed in this PR | A long query wraps, and is read out cut at 60 characters. |
| N180 | on desktops with classic scrollbars the page shifts by the scrollbar's width when the window opens | Fixed in this PR | Padding takes the scrollbar's place while the window is open. |
| N181 | test gaps — the non-lesson href check accepts any single path segment; the top bar test doesn't assert the Search button | Left | Test coverage. |
