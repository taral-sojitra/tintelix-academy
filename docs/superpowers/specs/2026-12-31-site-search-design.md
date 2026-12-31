# Site search

Taral approved this on 31 December 2026 by replying "next" to the proposal.

## Intent

The site has seven subjects, about 210 lessons, a cheatsheet for each one, eight Lab challenges and a components page. A learner who remembers a term ("p99", "LEFT JOIN", "idempotency") has no way to find where it is taught. Search fixes that from any page, without making pages heavier.

## Goals

1. A **Search** button in the top bar on every page. It shows a magnifier and "Search" on wide screens, and the icon alone below 720 px. It opens with `/` or Ctrl+K (⌘K), except while typing in a text field, editor or terminal.
2. A **search window**:
   - The box reads "Search lessons, cheatsheets and challenges".
   - Results update as you type.
   - Arrow keys move through the results, Enter opens one, and Esc closes the window and puts focus back on the Search button.
   - On a phone the window fills the screen.
3. **Results** show:
   - their kind and where they live (for example "Lesson · System Design › Measuring systems");
   - their name;
   - the line that matched, with the query's words highlighted.
4. **What's searched:**
   - every available lesson's topic, title, summary, promise and module, listed once, under its home subject;
   - each lesson's cheatsheet headings and lines, with their numbers filled in;
   - the eight Lab challenges and free build;
   - the Components cards;
   - the DSA guide pages;
   - the seven subject pages and the main pages: Practice, Cheatsheets, Design Lab and Components.
5. **Matching:**
   - Every query word must match the start of a word in the result.
   - Matches rank by where they're found: name, then title, then summary, module or subject, then cheatsheet headings, then cheatsheet lines.
   - Short forms are expanded: k8s, lb, db, dns, jwt, api, sql, dp.
   - If nothing matches, the search runs again allowing one typo in words of five letters or more.
   - Diacritics and case are ignored.
6. **A lesson matched only in its cheatsheet opens the cheatsheet,** and is labelled "Cheatsheet".
7. **With the box empty,** the window shows example searches that fill the box when chosen: p99, LEFT JOIN, Kafka, binary search, chmod.

## Non-goals

- A search results page with its own address.
- Searching Practice questions or full lesson narration.
- Search history.

## Anti-goals

- Making any page heavier before search is opened.
- A result that leads to a page that doesn't exist.
- A shortcut that steals `/` from a text field, editor or terminal.

## Approaches considered

- **A built-in index of names, summaries and cheatsheets (picked).** It's about 60 KB compressed and is fetched the first time search opens. It holds the terms lessons teach, because cheatsheets carry their numbers and names.
- **The full text of every lesson.** Rejected: about 300 KB compressed, and most of it is narration.
- **A hosted search service.** Rejected: an outside company, keys and a bill, for about 250 pages.

## Design

### The index

- `searchDocs()` in `@tintelix/content` builds every result as a plain object: id, kind, name, subtitle, where, href, summary, an optional cheatsheet href, and cheatsheet lines.
- Cheatsheet lines are prepared like this:
  - a lesson with a model has its numbers filled in, using the inputs its cheatsheet page uses;
  - any placeholder left over becomes "…";
  - `**` and backticks are taken out.
- The route `/search-index.json` serves it as a static file made at build time.

### The matcher

A pure module in the web app:
- `prepareIndex(docs)` turns each field to lower case, strips diacritics and splits it into words, once.
- `search(index, query, limit = 20)` gives hits. Each hit has the doc, where it opens (the lesson or its cheatsheet), its label, and a snippet with marked ranges.
- **Ranking:** each word scores by the best field it starts a word in (name 10, title 8, summary, module or subject 4, cheatsheet heading 3, cheatsheet line 2). A whole-word match gets a bonus. Ties go to lessons over other kinds, then to the shorter name.
- **Snippet:**
  - From a summary, it's the whole summary.
  - From a cheatsheet line, it's the matching line, cut to about 120 characters around the first match, with "…" at the cut ends.
  - A match on the name alone shows the summary.

### The window

- `SearchButton` sits in the top bar. It listens for the shortcuts, and on the first open it loads `SearchDialog` and the index.
- `SearchDialog` uses the combobox pattern:
  - an input with `role="combobox"`, `aria-expanded`, `aria-controls` and `aria-activedescendant`;
  - a list with `role="listbox"` whose options are links;
  - a polite live region that says "12 results" or "No results for …";
  - "Loading…" while the index arrives;
  - if the index can't load, "Search couldn't load. Check your connection and try again", with a Try again button.
- Focus stays inside the window. Clicking outside it closes it. Opening a result closes the window.

## Constraints

- No new dependencies.
- The top bar's added code is the button and the shortcut listener. The window loads on demand.
- 390 px wide, keyboard use, both themes.

## Left to the builder

- The exact snippet length and how ties break further.
- Visual details.
