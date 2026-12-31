# Found on Google, Shared with a Card Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every page has a unique title, its own description, a canonical address and a preview card. The site has a sitemap, a robots file, icons and a manifest.

**Architecture:**
- One site helper (`apps/web/app/site.ts`) owns the address, the name and a `pageMeta()` builder that every page's metadata goes through.
- Next's metadata files (`sitemap.ts`, `robots.ts`, `manifest.ts`, `opengraph-image.tsx`) generate the rest at build, from the content.
- Icons are static files rendered once from `icon.svg`.

**Tech Stack:** Next.js 16 metadata API and `next/og` `ImageResponse` (built in), Vitest, Python Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-31-seo-sharing-design.md`

## Global Constraints

- No new dependencies.
- Address: `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "tintelix-academy.vercel.app"}`.
- Home title: "Tintelix: system design, DSA, SQL and more, animated". Template: "%s · Tintelix".
- Cheatsheet title: "{topic} cheatsheet · {subject}". 404 title: "Page not found". 404 text: "The address may be mistyped, or the page may have moved."
- Preview images are 1200×630 PNG. `twitter:card` is `summary_large_image`.
- Sitemap: every built page once (440 today), absolute addresses. Robots disallows `/sandbox/`.
- Commits are unsigned. Never commit `apps/web/next-env.d.ts`, `apps/web/AGENTS.md` or `apps/web/e2e/__pycache__`. Don't run prettier.

## Review Focus

1. **A page added later without metadata:** it must still get a unique title and its own description, so the test walks every route that `generateStaticParams` builds, not a hand list. Test in Task 1.
2. **A child page's `openGraph` replacing the parent's:** the preview image and site name must survive on every page type. Check the built HTML of a lesson, a cheatsheet, a challenge and Practice in the Task 4 flow.
3. **Unknown addresses** (`/system-design/no-such-lesson`): the title is "Page not found", not the home title. Test in the Task 4 flow.
4. **Characters in titles** (apostrophes, `&`, `→`, long titles): cards don't overflow and tags are escaped. Check by eye on the longest title in Task 3, and in the Task 4 HTML check.
5. **Preview builds:** a Vercel preview build has no production address, so it falls back to the vercel.app address and never points at a preview host. Test in Task 1 (helper with the variable unset).

---

### Task 1: The site helper, and metadata for every page

**Files:**
- Create: `apps/web/app/site.ts`
- Modify:
  - `apps/web/app/layout.tsx`
  - `apps/web/app/page.tsx` (if it sets metadata)
  - `apps/web/app/not-found.tsx`
  - `apps/web/app/practice/page.tsx`
  - `apps/web/app/lab/page.tsx`
  - `apps/web/app/lab/build/page.tsx`
  - `apps/web/app/lab/[id]/page.tsx`
  - `apps/web/app/components/page.tsx`
  - `apps/web/app/cheatsheets/page.tsx`
  - `apps/web/app/[subject]/page.tsx`
  - `apps/web/app/[subject]/[slug]/page.tsx`
  - `apps/web/app/[subject]/[slug]/cheatsheet/page.tsx`
- Test: `apps/web/app/seo.test.ts` (new)

**Interfaces:**
- Produces:
  - `SITE_URL: URL`, `SITE_NAME = "Tintelix"`, `SITE_LINE: string` (today's description line);
  - `siteUrl(env?: Record<string, string | undefined>): URL`;
  - `pageMeta({ title, description, path }: { title?: string; description: string; path: string }): Metadata`. It sets `title`, `description`, `alternates.canonical = path`, `openGraph { title: full title, description, url: path, siteName, type: "website" }` and `twitter { card: "summary_large_image", title, description }`;
  - `fullTitle(title?: string): string`, using the template, or the home title when no title is given.

- [ ] **Step 1: Write the failing tests in `seo.test.ts`.** A helper `allPages()` returns `{ path, meta }` for:
  - every static page;
  - every param of `[subject]`, `[subject]/[slug]`, `[subject]/[slug]/cheatsheet` and `lab/[id]`, by calling each module's `generateStaticParams()` and `generateMetadata({ params: Promise.resolve(p) })` (or its `metadata`).

  Then:
  - `it("gives every page a unique full title")`: the titles' set size equals the page count. Home's is "Tintelix: system design, DSA, SQL and more, animated".
  - `it("gives every page its own description")`: every description is non-empty, and none but Home equals `SITE_LINE`.
  - `it("names each page's own address as canonical, and the preview's")`: `alternates.canonical === path` and `openGraph.url === path`. `openGraph.title` is the full title, and `twitter.card === "summary_large_image"`.
  - `it("titles cheatsheets with their subject")`: the APIs and System Design Idempotency cheatsheets are "Idempotency cheatsheet · APIs" and "Idempotency cheatsheet · System Design".
  - `it("takes the site address from Vercel's production address, or the vercel.app one")`: `siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "tintelix.dev" }).href === "https://tintelix.dev/"` and `siteUrl({}).href === "https://tintelix-academy.vercel.app/"`.
- [ ] **Step 2: Run.** `timeout 300 pnpm vitest run apps/web/app/seo.test.ts`. Expected: FAIL (`./site` is missing).
- [ ] **Step 3: Implement** `site.ts`, then route each page's metadata through `pageMeta`.
  - Layout: `metadataBase: SITE_URL`, `title: { default: home title, template }`, `description: SITE_LINE`, plus Home's `openGraph`, `twitter` and `alternates` via `pageMeta({ description: SITE_LINE, path: "/" })`.
  - Descriptions:
    - subject: `s.blurb`;
    - lesson: unchanged (`lesson.promise`, or `page.blurb` for a guide);
    - cheatsheet: the lesson's promise;
    - challenge: `oneLine`;
    - Practice, Lab, free build, Components and Cheatsheets: written lines taken from each page's lead.
  - 404:
    - `not-found.tsx` exports `metadata = { title: "Page not found" }` and shows the new text;
    - `generateMetadata` for an unknown lesson, cheatsheet, subject or challenge returns `{ title: "Page not found" }`.
- [ ] **Step 4: Run.** Expected: PASS. Then `pnpm typecheck`.
- [ ] **Step 5: Commit.** `feat(seo): a title, description and canonical address for every page`

### Task 2: Sitemap, robots, manifest and icons

**Files:**
- Create:
  - `apps/web/app/sitemap.ts`, `apps/web/app/robots.ts`, `apps/web/app/manifest.ts`
  - `apps/web/app/apple-icon.png` (180×180), `apps/web/app/favicon.ico` (16/32/48)
  - `apps/web/public/icons/192.png`, `apps/web/public/icons/512.png`
- Test: `apps/web/app/seo.test.ts`

**Interfaces:**
- Consumes: `SITE_URL`, `SITE_NAME`, `SITE_LINE`, and Task 1's `allPages()` test helper.

- [ ] **Step 1: Write the failing tests.**
  - `it("lists every built page in the sitemap once, with absolute addresses")`: `sitemap().map(e => e.url)` equals `allPages().map(p => new URL(p.path, SITE_URL).href)` as sets, with no duplicates, and its length is 440.
  - `it("lets crawlers in, except the API sandbox, and points them at the sitemap")`.
  - `it("describes the app for 'Add to home screen'")`: name, short_name, description `SITE_LINE`, `start_url "/"`, `display "standalone"`, `theme_color` and `background_color` from Warm, and 192 and 512 icons whose files exist.
  - `it("has an iPhone icon and a classic favicon")`: the files exist; the PNG header is 180×180; the ICO lists 16, 32 and 48.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `sitemap()` is built from the same sources as the pages' `generateStaticParams`, plus the static pages.
  - Render the PNGs from `icon.svg` with Playwright (one-off script, outside the repo); build the ICO with Pillow.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit.** `feat(seo): sitemap, robots, manifest and icons`

### Task 3: Preview cards

**Files:**
- Create:
  - `apps/web/app/og/card.tsx` (the shared renderer and fonts)
  - `apps/web/app/opengraph-image.tsx` (the site card)
  - `apps/web/app/[subject]/opengraph-image.tsx`
  - `apps/web/app/[subject]/[slug]/opengraph-image.tsx`
  - `apps/web/app/[subject]/[slug]/cheatsheet/opengraph-image.tsx`
  - `apps/web/app/lab/[id]/opengraph-image.tsx`
- Test: `apps/web/app/seo.test.ts`

**Interfaces:**
- Produces: `card({ eyebrow, title, sub }: { eyebrow: string; title: string; sub?: string }): Promise<ImageResponse>`, at size `{ width: 1200, height: 630 }`, `contentType "image/png"`.

- [ ] **Step 1: Write the failing test.** `it("has a 1200×630 preview card for every lesson, cheatsheet, subject and challenge")`. Each route's image module:
  - exports `size` equal to `{ width: 1200, height: 630 }` and `contentType` equal to `"image/png"`;
  - has `generateStaticParams` that returns the same params as its page;
  - sets `dynamicParams = false`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `card` draws:
    - Warm's background and a soft orange glow;
    - the logo, with "Tintelix · {subject}" in Inter 600;
    - the title in Bricolage Grotesque 700, sized down for long titles;
    - the topic in IBM Plex Mono 500;
    - "Watch it move →" bottom right.
  - Fonts are read from `@fontsource` `.woff` files.
  - The site card: "Tintelix", the home title and `SITE_LINE`.
- [ ] **Step 4: Run.** Expected: PASS. Build, and look at the cards for a lesson, a cheatsheet, a subject, a challenge, the site, and the longest title.
- [ ] **Step 5: Commit.** `feat(seo): a preview card for every lesson, cheatsheet, subject and challenge`

### Task 4: Smoke flow

**Files:**
- Modify: `apps/web/e2e/lesson_smoke.py` (new flow `seo_flow`, added to the flow list after `dsa_stage_contrast`)

- [ ] **Step 1: Add `seo_flow`.** On the production build:
  - `/robots.txt` has `Disallow: /sandbox/` and the sitemap line.
  - `/sitemap.xml` has 440 `<loc>` entries.
  - For `/system-design/caching`, `/sql/select/cheatsheet`, `/lab/recipe-rush` and `/practice`: `og:title`, `og:description`, `og:image`, `og:site_name`, `twitter:card` and `link rel=canonical` are set. The canonical uses the site address. `og:image` returns 200, `image/png`, 1200×630.
  - `/no-such-page` and `/system-design/no-such-lesson` are titled "Page not found · Tintelix" and show the new text.
  - `/apple-icon.png`, `/favicon.ico` and `/manifest.webmanifest` return 200.
- [ ] **Step 2: Run it on the main build (before the branch).** Expected: FAIL.
- [ ] **Step 3: Run it on this branch's build.** Expected: ok.
- [ ] **Step 4: Commit.** `test(e2e): sitemap, robots, previews, icons and 404 title`

## Final checks

- `timeout 590 pnpm vitest run`, `pnpm -w run lint` and `pnpm typecheck` all pass.
- `(cd apps/web && timeout 590 pnpm build)` builds every preview image statically; `light.py` is clean.
- The phone crawl (`/tmp/audit/crawl.py phone`) finds no errors, and no duplicate titles across the 440 pages.
- Smoke on production passes: `seo_flow lesson_flow home_start_here practice_flow lab_flow sql_cheatsheet site_search_flow components_fit`.
