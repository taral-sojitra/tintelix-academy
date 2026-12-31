# Found on Google, shared with a proper card

Item 2 of the whole-site audit (31 Dec 2026). Approved by Taral ("next", 17:52).

## Intent

People find Tintelix on Google, and a lesson shared on WhatsApp or LinkedIn shows a proper card (title, image, one line) instead of a bare address. Today there is no sitemap, no robots file, no link-preview tags, no page address the site states for itself, generic descriptions on most pages, two duplicate cheatsheet titles, a home title that names one subject, and no iPhone or classic favicon.

## Goals

1. **The site's own address.** `metadataBase` comes from Vercel's production address (`VERCEL_PROJECT_PRODUCTION_URL`), falling back to `tintelix-academy.vercel.app`, so a future custom domain is picked up without a code change.
2. **Sitemap and robots, generated at build.**
   - `/sitemap.xml` lists every page (442 today: Home, Practice, Lab, free build, 8 challenges, Components, Cheatsheets, 7 subjects, every lesson and DSA guide, every cheatsheet). It is built from the same content as the pages, so new lessons join on their own, and lists no address twice.
   - `/robots.txt` allows everything except the API practice sandbox (`/sandbox/`) and points to the sitemap.
3. **A preview card for every page.**
   - Lessons, cheatsheets, subjects and Lab challenges each get their own 1200×630 image, made at build with Next's built-in image generator and the site's own fonts. The image shows the logo with "Tintelix · {subject}", the hook title, the topic, and "Watch it move →", on Warm's colours.
   - Every other page uses one site card.
   - `og:title`, `og:description`, `og:url`, `og:site_name` and `twitter:card = summary_large_image` are set on every page.
4. **A description for every page.**
   - Subjects: their blurb. Challenges: their one-line summary. Cheatsheets: the lesson's promise.
   - Practice, Design Lab, free build, Components, Cheatsheets: a written line each.
   - Home keeps the site line.
   - No page other than Home uses the site line.
5. **Titles.**
   - Home: "Tintelix: system design, DSA, SQL and more, animated".
   - Cheatsheets add their subject: "{topic} cheatsheet · {subject}".
   - "Page not found" has its own title. Its text becomes "The address may be mistyped, or the page may have moved.", with "Back to all subjects".
   - Every page's full title is unique.
6. **The main address.** Every page states its canonical address, so a lesson opened at `?step=3` counts as the same page.
7. **Icons and install.**
   - An iPhone home-screen icon (180×180) and a classic `favicon.ico` (16, 32, 48), both made from today's logo.
   - A web app manifest (name, short name, description, Warm's colours, 192 and 512 px icons), so "Add to home screen" shows the right name and icon.

## Non-goals

- Structured data for Google's course results, analytics, a custom domain, and per-language versions.
- Changing any page's look or content beyond the 404 text.

## Anti-goals

- A sitemap or titles that drift from the real pages.
- Preview images that slow page loads: they are separate files that only crawlers and chat apps fetch.

## Approaches considered

- **Next's built-in metadata files (chosen):** `sitemap.ts`, `robots.ts`, `manifest.ts`, `opengraph-image.tsx` per route, and static icon files. Everything is generated at build from the content, with no new dependencies.
- **Handwritten files in `public/`:** rejected. They drift as lessons are added.
- **One shared preview image:** rejected. Every shared lesson would look the same; per-page cards are the point of sharing a lesson.

## Verification

- Unit tests:
  - the sitemap matches the set of built pages exactly, once each, with absolute addresses;
  - robots and the manifest are as above;
  - every page has a unique full title, its own description and a canonical address.
- A smoke flow on the production build checks `/robots.txt`, `/sitemap.xml` (442 entries), a lesson's tags, its preview image (200, `image/png`, 1200×630), the 404 title, the iPhone icon, the favicon and the manifest.
- Preview images are checked by eye for a lesson, a cheatsheet, a subject, a challenge and the site card.

## Left to the builder

The exact card layout, the written descriptions, the site helper's name and location, and how icons are rendered from the SVG.
