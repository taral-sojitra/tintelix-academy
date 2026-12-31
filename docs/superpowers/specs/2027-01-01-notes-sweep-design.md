# Notes sweep: audit item 5 — design

## Why

181 small notes have piled up in past reviews. Many were fixed along the way, but nobody had checked which
ones still hold. Taral approved "learners first": check every note against today's site, write down what
happened to each, and fix in one PR the ones a learner would notice.

## Scope

- In: the 147 notes outside Linux (N035–N181 in the record). The 34 Linux notes (N001–N034) belong to audit
  item 6 (Linux content and simulator), and stay there.
- Out: code-only tidying (names, comments, test gaps, chunk sizes). These are listed as "left", with why.

## What ships

1. **A record** (`docs/superpowers/notes-sweep-2027-01.md`): every in-scope note marked fixed already /
   fixed in this PR / left (with why) / your call.
2. **Site search** (N170–N180):
   - The index fills DSA cheatsheet numbers the way the cheatsheet page does (`cheatsheetCounts`), and leaves
     literal braces that the page shows as they are (`/orders/{id}`), instead of turning them into "…".
   - The index adds the DSA pattern card (Signal, Reach for, Ask yourself, Why it works, Trap), Time and space,
     Questions to ask; and the SQL/API/Linux Syntax card and Watch out, as headed sheet sections matching the page.
   - A summary snippet shows the whole summary; only cheatsheet lines and extras are cut around the match.
   - Words keep their combining marks, so a pasted "résumé" with decomposed accents is still one word.
   - Ctrl/Cmd/Shift-click or a middle click on a result opens it elsewhere and leaves the window open here. A
     result for the page you're already on closes the window and puts focus back on the Search button.
   - Enter while an input method is composing doesn't open a result.
   - Result links don't prefetch.
   - A long unbroken query wraps in "No results for …", and the announced copy is cut at 60 characters.
   - Opening the window keeps the page from shifting where a classic scrollbar disappears.
   - "/" opens search from a slider, checkbox, radio button or other non-text input.
   - A keydown with no key (autofill) is ignored; on a Mac, Ctrl+K in a text field is left to the field.
3. **Practice** (N112): spot-11 asks for an action, like the other pattern prompts.
4. **Design Lab** (N162): a partner put back by the repair keeps its app-server link when the link was
   already there, rather than having it toggled off.
5. **Wording at 1** (N056): queueing ("each is"), scaling ("only 1×"), subnetting ("for devices each") read
   right when the slider sits at 1.

## Approaches

- **Fix only the search leftovers and spot-11** — smallest, but leaves known wording at slider ends.
- **Learners first (picked)** — check everything, fix what a learner would notice, record the rest.
- **Fix every note** — also the code-only ones; a bigger diff that learners never see.

## Rulings left to the builder

- Mac Ctrl+K: kept outside text fields (people use it), given to the field inside one.
- A same-page result counts as "the page you're on" when its path matches and it has no hash. A place on the page (#…) is still somewhere to go; when the address already ends in it, the page scrolls there itself (final review).
