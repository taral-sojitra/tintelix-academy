// @vitest-environment node
import type { Metadata } from "next";
import { describe, expect, it } from "vitest";
import * as Subject from "./[subject]/page";
import * as Lesson from "./[subject]/[slug]/page";
import * as Sheet from "./[subject]/[slug]/cheatsheet/page";
import * as Cheatsheets from "./cheatsheets/page";
import * as Components from "./components/page";
import * as LabChallenge from "./lab/[id]/page";
import * as Lab from "./lab/page";
import * as FreeBuild from "./lab/build/page";
import * as Layout from "./layout";
import * as Home from "./page";
import * as Practice from "./practice/page";
import * as Progress from "./progress/page";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import manifest from "./manifest";
import robots from "./robots";
import { fullTitle, SITE_LINE, SITE_URL, siteUrl } from "./site";
import sitemap, { STATIC_PATHS } from "./sitemap";
import * as SubjectCard from "./[subject]/opengraph-image";
import * as LessonCard from "./[subject]/[slug]/opengraph-image";
import * as SheetCard from "./[subject]/[slug]/cheatsheet/opengraph-image";
import * as ChallengeCard from "./lab/[id]/opengraph-image";
import * as SiteCard from "./opengraph-image";

type Page = { path: string; meta: Metadata };
type Module<P> = { generateStaticParams: () => P[]; generateMetadata: (a: { params: Promise<P> }) => Promise<Metadata> };

async function dynamic<P extends Record<string, string>>(mod: Module<P>, path: (p: P) => string): Promise<Page[]> {
  return Promise.all(mod.generateStaticParams().map(async (p) => ({ path: path(p), meta: await mod.generateMetadata({ params: Promise.resolve(p) }) })));
}

/** Every route the app has: a static page's metadata, or a dynamic route's module and how its params make a path. */
const ROUTES: Record<string, Metadata | { mod: Module<Record<string, string>>; path: (p: Record<string, string>) => string }> = {
  "/": Home.metadata,
  "/practice": Practice.metadata,
  "/progress": Progress.metadata,
  "/lab": Lab.metadata,
  "/lab/build": FreeBuild.metadata,
  "/components": Components.metadata,
  "/cheatsheets": Cheatsheets.metadata,
  "/[subject]": { mod: Subject as unknown as Module<Record<string, string>>, path: (p) => `/${p.subject}` },
  "/[subject]/[slug]": { mod: Lesson as unknown as Module<Record<string, string>>, path: (p) => `/${p.subject}/${p.slug}` },
  "/[subject]/[slug]/cheatsheet": { mod: Sheet as unknown as Module<Record<string, string>>, path: (p) => `/${p.subject}/${p.slug}/cheatsheet` },
  "/lab/[id]": { mod: LabChallenge as unknown as Module<Record<string, string>>, path: (p) => `/lab/${p.id}` },
};

/** The route of every page.tsx under the app folder ("/", "/practice", "/[subject]/[slug]/cheatsheet", …). */
function pageRoutes(dir: string, base = ""): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return pageRoutes(p, `${base}/${name}`);
    return name === "page.tsx" ? [base || "/"] : [];
  });
}

/** Every page the site builds, with its metadata: static pages plus every param each dynamic route builds. */
export async function allPages(): Promise<Page[]> {
  const out: Page[] = [];
  for (const [route, r] of Object.entries(ROUTES)) {
    if ("mod" in r) out.push(...(await dynamic(r.mod, r.path)));
    else out.push({ path: route, meta: r as Metadata });
  }
  return out;
}

const titleOf = (m: Metadata) => (typeof m.title === "string" ? fullTitle(m.title) : fullTitle());

describe("what Google and chat apps see", () => {
  it("gives every page a unique full title", async () => {
    const pages = await allPages();
    const titles = pages.map((p) => titleOf(p.meta));
    const dupes = titles.filter((t, i) => titles.indexOf(t) !== i);
    expect(dupes).toEqual([]);
    expect(titleOf(pages[0]!.meta)).toBe("Tintelix: system design, DSA, SQL and more, animated");
    expect(pages.length).toBeGreaterThanOrEqual(440);
  });

  it("gives every page its own description", async () => {
    const pages = await allPages();
    const missing = pages.filter((p) => !p.meta.description).map((p) => p.path);
    const generic = pages.filter((p) => p.path !== "/" && p.meta.description === SITE_LINE).map((p) => p.path);
    expect(missing).toEqual([]);
    expect(generic).toEqual([]);
    // Google prefers each page's own line: a cheatsheet doesn't repeat its lesson's word for word.
    const descs = pages.map((p) => String(p.meta.description));
    expect(descs.filter((d, i) => descs.indexOf(d) !== i)).toEqual([]);
  });

  it("names each page's own address as canonical, and the preview's", async () => {
    const bad: string[] = [];
    for (const { path, meta } of await allPages()) {
      const og = meta.openGraph as { title?: string; url?: string; siteName?: string } | undefined;
      const tw = meta.twitter as { card?: string } | undefined;
      if (meta.alternates?.canonical !== path) bad.push(`${path}: canonical ${String(meta.alternates?.canonical)}`);
      if (og?.url !== path) bad.push(`${path}: og:url ${og?.url}`);
      if (og?.title !== titleOf(meta)) bad.push(`${path}: og:title ${og?.title}`);
      if (og?.siteName !== "Tintelix") bad.push(`${path}: og:site_name ${og?.siteName}`);
      if (tw?.card !== "summary_large_image") bad.push(`${path}: twitter:card ${tw?.card}`);
    }
    expect(bad).toEqual([]);
  });

  it("titles cheatsheets with their subject", async () => {
    const pages = await allPages();
    const of = (path: string) => titleOf(pages.find((p) => p.path === path)!.meta);
    expect(of("/apis/idempotency/cheatsheet")).toBe("Idempotency cheatsheet · APIs · Tintelix");
    expect(of("/system-design/idempotency/cheatsheet")).toBe("Idempotency cheatsheet · System Design · Tintelix");
  });

  it("takes the site address from Vercel's production address, or the vercel.app one", () => {
    expect(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "tintelix.dev" }).href).toBe("https://tintelix.dev/");
    expect(siteUrl({}).href).toBe("https://tintelix-academy.vercel.app/");
  });

  it("titles a page that isn't there 'Page not found'", async () => {
    expect(await Lesson.generateMetadata({ params: Promise.resolve({ subject: "system-design", slug: "no-such-lesson" }) })).toMatchObject({ title: "Page not found" });
    expect(await Sheet.generateMetadata({ params: Promise.resolve({ subject: "sql", slug: "nope" }) })).toMatchObject({ title: "Page not found" });
    expect(await Subject.generateMetadata({ params: Promise.resolve({ subject: "nope" }) })).toMatchObject({ title: "Page not found" });
    expect(await LabChallenge.generateMetadata({ params: Promise.resolve({ id: "nope" }) })).toMatchObject({ title: "Page not found" });
  });

  it("lists every built page in the sitemap once, with absolute addresses", async () => {
    const urls = sitemap().map((e) => e.url);
    const want = (await allPages()).map((p) => new URL(p.path, SITE_URL).href);
    expect(new Set(urls).size).toBe(urls.length);
    expect([...urls].sort()).toEqual([...want].sort());
    expect(urls.length).toBeGreaterThanOrEqual(440);
  });

  it("lets crawlers in, except the API sandbox, and points them at the sitemap", () => {
    const r = robots();
    const rule = Array.isArray(r.rules) ? r.rules[0]! : r.rules;
    expect(rule).toMatchObject({ userAgent: "*", allow: "/", disallow: "/sandbox/" });
    expect(r.sitemap).toBe(new URL("/sitemap.xml", SITE_URL).href);
  });

  it("describes the app for 'Add to home screen'", () => {
    const m = manifest();
    expect(m).toMatchObject({ name: "Tintelix", short_name: "Tintelix", description: SITE_LINE, start_url: "/", display: "standalone", theme_color: "#e0602f", background_color: "#f6efe3" });
    expect(m.icons!.map((i) => i.sizes)).toEqual(["192x192", "512x512"]);
    for (const i of m.icons!) expect(existsSync(join(__dirname, "../public", i.src))).toBe(true);
  });

  it("has an iPhone icon and a classic favicon", () => {
    const png = readFileSync(join(__dirname, "apple-icon.png"));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([180, 180]);
    const ico = readFileSync(join(__dirname, "favicon.ico"));
    const count = ico.readUInt16LE(4);
    const sizes = Array.from({ length: count }, (_, k) => ico[6 + k * 16] || 256).sort((a, b) => a - b);
    expect(sizes).toEqual([16, 32, 48]);
  });

  it("has a 1200×630 preview card for every lesson, cheatsheet, subject and challenge, and one for the site", () => {
    const pairs = [
      [SubjectCard, Subject],
      [LessonCard, Lesson],
      [SheetCard, Sheet],
      [ChallengeCard, LabChallenge],
    ] as const;
    for (const [card, page] of pairs) {
      expect(card.size).toEqual({ width: 1200, height: 630 });
      expect(card.contentType).toBe("image/png");
      expect(card.dynamicParams).toBe(false);
      expect(card.generateStaticParams()).toEqual(page.generateStaticParams());
      expect(typeof card.default).toBe("function");
    }
    expect(SiteCard.size).toEqual({ width: 1200, height: 630 });
    expect(SiteCard.contentType).toBe("image/png");
  });

  it("names the site card on pages without a card of their own, and no card on pages with one", async () => {
    // A page's own preview settings replace the inherited ones, so a card-less page must name the site card; a page
    // with its own card file must name none, or the named card would win over its file.
    const plain: readonly string[] = STATIC_PATHS;
    for (const { path, meta } of await allPages()) {
      const og = meta.openGraph as { images?: unknown } | undefined;
      const tw = meta.twitter as { images?: unknown } | undefined;
      const want = plain.includes(path) ? ["/opengraph-image"] : undefined;
      expect([path, og?.images, tw?.images]).toEqual([path, want, want]);
    }
  });

  it("keeps Home's address and preview on Home: the layout gives other pages only site-wide defaults", () => {
    // A page that forgets its own metadata must not claim to be Home.
    const og = Layout.metadata.openGraph as { url?: unknown; title?: unknown } | undefined;
    expect(Layout.metadata.alternates?.canonical).toBeUndefined();
    expect(og?.url).toBeUndefined();
    expect(og?.title).toBeUndefined();
    expect(Layout.metadata.description).toBeUndefined();
    expect(Home.metadata.alternates?.canonical).toBe("/");
    expect(Home.metadata.description).toBe(SITE_LINE);
  });

  it("covers every page file the app has, so a new route can't slip past these checks or the sitemap", () => {
    const found = pageRoutes(join(__dirname)).sort();
    expect(found).toEqual(Object.keys(ROUTES).sort());
    expect([...STATIC_PATHS].sort()).toEqual(found.filter((r) => !r.includes("[")));
  });
});
