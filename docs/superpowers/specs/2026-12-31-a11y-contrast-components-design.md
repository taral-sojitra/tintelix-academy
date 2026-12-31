# Readable for everyone: contrast, Components fit, accessible names

Item 1 of the whole-site audit (31 Dec 2026). Approved by Taral ("next", 15:49).

## Intent

Everyone can read and use the site: on any phone, with a keyboard, a screen reader or voice control. The audit's automated WCAG 2.1 AA check (axe-core on 31 pages, both themes) found 1,524 contrast failures on 28 pages plus four other rule failures, and the phone crawl found one page wider than the screen.

## Goals

1. **Components page fits.** Cards are never wider than the screen; long number rows wrap under their label. At 390 px and 1440 px the page doesn't scroll sideways.
2. **Contrast, fixed at the source.** Every text colour reaches 4.5:1 on every light background it sits on, in both themes, by changing the theme colours, not page by page.
   - A new `--primary-fill` colour for fills that carry white text (buttons, step checks, badges, numbered dots): a deeper orange in Warm (about `#c94d1e`, 4.6:1 with white); Blueprint keeps `#2563ff` (4.9:1). Accents, bars, lines and icons keep `--primary`.
   - `--faint` darker in both themes (Warm about `#786750`, Blueprint about `#606b7f`), so small grey text passes. It ends up close to `--muted`; size and weight carry the hierarchy.
   - Warm `--muted` nudged darker (it fails on the pale-orange background, 4.46:1); Warm `--label` and `--node-sub` (diagram labels, 4.2–4.3:1) darker.
   - Status inks (`--green-ink`, `--amber-ink`, `--red-ink`, `--primary-ink`) pass on every light background and on their own soft background, in both themes.
   - A unit test pins every such pair at ≥ 4.5:1.
3. **Voice names match what's shown** (WCAG 2.5.3 Label in Name).
   - Step buttons (lesson track, DSA narrative, SQL/API/Linux walkthrough dots): named "Step N: {what the button shows}"; the full title stays available as a hover hint. Dot buttons that show nothing keep "Step N: {title}".
   - Design Lab part buttons: named by the visible part name; the note is read as a description.
4. **Scrollable code is reachable.** Cheatsheet code (syntax cards, code blocks) wraps instead of scrolling sideways; the DSA code panel's scroller can be focused (Tab) and scrolled with arrow keys, with a label.
5. **No nested controls.** Each search result is a single link that is itself the listbox option (`<a role="option">`), so Ctrl/⌘-click still works; the lesson diagram host becomes a labelled figure (`role="figure"`), not an image containing controls.
6. **Links in text are distinguishable.** Links inside cheatsheet and lesson body text are underlined.

## Non-goals

- Redesigning the palette or the orange brand look beyond these colours.
- The other audit items (SEO and sharing, page weight, progress backup, search leftovers, content).
- Adding axe-core to the project: no new dependencies. The check is re-run from a scratch install as part of verification.

## Anti-goals

- A visibly different site: the change should read as "a bit crisper", not a re-skin.
- Breaking Blueprint's dark diagram stage: colours used on it must still pass there.

## Approaches considered

- **Theme colours at the source (chosen).** A few token changes fix ~1,500 spots and can't drift; a test guards them.
- **Patch each element.** Rejected: 1,500 spots, inconsistent, drifts back.
- **Darken `--primary` everywhere.** Rejected: changes the brand look more than needed; accents and bars don't carry text.

## Verification

- The same axe-core WCAG 2.1 A/AA run (31 pages × Warm desktop, Blueprint desktop, Warm phone, plus the open search window) shows zero violations.
- The phone and desktop crawls find no page wider than the screen.
- Unit tests, lint, typecheck, build, light pages check, and the smoke flows for lessons, Lab, search, practice and Components pass; screenshots in both themes look like today's site, a bit crisper.

## Left to the builder

Exact colour values (lightest shade that passes, ≥ 4.6:1 for headroom), which elements switch to `--primary-fill`, the hover-hint mechanism for step buttons, and how the Lab note is exposed as a description.
