/** The three DSA pages beside the lessons (LLD §12). Their slugs are reserved: no lesson may take one. */
export const DSA_PAGES = [
  { slug: "which-pattern", title: "Which pattern?", blurb: "Answer yes or no about a problem's structure, and land on the lesson that fits." },
  { slug: "tintelix-50", title: "The Tintelix 50", blurb: "The 50 problems that appear in at least three of five well-known lists, each linked to its lesson." },
  { slug: "patterns", title: "Pattern cheatsheet", blurb: "Every lesson's pattern card on one page, with the input-size table and the bits card." },
] as const;
export type DsaPageSlug = (typeof DSA_PAGES)[number]["slug"];
export const isDsaPage = (slug: string): slug is DsaPageSlug => DSA_PAGES.some((p) => p.slug === slug);
