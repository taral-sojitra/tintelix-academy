import type { MetadataRoute } from "next";
import { generateStaticParams as subjectParams } from "./[subject]/page";
import { generateStaticParams as lessonParams } from "./[subject]/[slug]/page";
import { generateStaticParams as sheetParams } from "./[subject]/[slug]/cheatsheet/page";
import { generateStaticParams as challengeParams } from "./lab/[id]/page";
import { SITE_URL } from "./site";

/** The pages with no params. seo.test.ts checks this against every page.tsx in the app, so a new page can't be missed. */
export const STATIC_PATHS = ["/", "/practice", "/progress", "/lab", "/lab/build", "/components", "/cheatsheets"] as const;

/** Every page the site builds, from the same lists the pages are built from, so new lessons join on their own. */
export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    ...STATIC_PATHS,
    ...subjectParams().map((p) => `/${p.subject}`),
    ...lessonParams().map((p) => `/${p.subject}/${p.slug}`),
    ...sheetParams().map((p) => `/${p.subject}/${p.slug}/cheatsheet`),
    ...challengeParams().map((p) => `/lab/${p.id}`),
  ];
  return [...new Set(paths)].map((path) => ({ url: new URL(path, SITE_URL).href }));
}
