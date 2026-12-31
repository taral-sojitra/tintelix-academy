import type { Metadata } from "next";

export const SITE_NAME = "Tintelix";
/** Home's title, and the title a page without its own falls back to. */
export const HOME_TITLE = "Tintelix: system design, DSA, SQL and more, animated";
/** The site's one-line description: Home's, and nobody else's. */
export const SITE_LINE = "Interactive, animated lessons in system design, networks, APIs, Linux, microservices, SQL and DSA.";
const TEMPLATE = "%s · Tintelix";
/** The site-wide preview card (app/opengraph-image.tsx). */
const SITE_CARD = "/opengraph-image";

/**
 * The site's own address: Vercel's production address when it builds production (a custom domain is picked up
 * on its own), else the vercel.app one. A preview build has no production address, so it never names a preview host.
 */
export function siteUrl(env: Record<string, string | undefined> = process.env): URL {
  return new URL(`https://${env.VERCEL_PROJECT_PRODUCTION_URL || "tintelix-academy.vercel.app"}`);
}

export const SITE_URL = siteUrl();

/** A page's full title as a browser tab, Google and a chat app show it. */
export function fullTitle(title?: string): string {
  return title ? TEMPLATE.replace("%s", title) : HOME_TITLE;
}

/** Everything Google and chat apps read about a page: title, description, canonical address and the preview's text. */
export function pageMeta({ title, description, path, ownCard = false }: { title?: string; description: string; path: string; ownCard?: boolean }): Metadata {
  const full = fullTitle(title);
  // A page's preview settings replace the inherited ones, so a page without a card of its own names the site card.
  // A page with its own (an opengraph-image file beside it) names none, or the named one would win over its file.
  const images = ownCard ? {} : { images: [SITE_CARD] };
  return {
    ...(title ? { title } : {}),
    description,
    alternates: { canonical: path },
    openGraph: { title: full, description, url: path, siteName: SITE_NAME, type: "website", locale: "en", ...images },
    twitter: { card: "summary_large_image", title: full, description, ...images },
  };
}

/** For an address that names nothing: its own title, and kept out of search results. */
export const NOT_FOUND: Metadata = { title: "Page not found", robots: { index: false } };
