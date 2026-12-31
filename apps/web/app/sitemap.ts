import type { MetadataRoute } from "next";
import { generateStaticParams as subjectParams } from "./[subject]/page";
import { generateStaticParams as lessonParams } from "./[subject]/[slug]/page";
import { generateStaticParams as sheetParams } from "./[subject]/[slug]/cheatsheet/page";
import { generateStaticParams as challengeParams } from "./lab/[id]/page";
import { SITE_URL } from "./site";

/** Every page the site builds, from the same lists the pages are built from, so new lessons join on their own. */
export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    "/",
    "/practice",
    "/lab",
    "/lab/build",
    "/components",
    "/cheatsheets",
    ...subjectParams().map((p) => `/${p.subject}`),
    ...lessonParams().map((p) => `/${p.subject}/${p.slug}`),
    ...sheetParams().map((p) => `/${p.subject}/${p.slug}/cheatsheet`),
    ...challengeParams().map((p) => `/lab/${p.id}`),
  ];
  return [...new Set(paths)].map((path) => ({ url: new URL(path, SITE_URL).href }));
}
