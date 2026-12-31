import { DSA_PAGES, getSubject, lessonFacts } from "@tintelix/content";
import { card, CARD_SIZE, CARD_TYPE } from "../../og/card";

export { generateStaticParams } from "./page";
export const dynamicParams = false;
export const size = CARD_SIZE;
export const contentType = CARD_TYPE;
export const alt = "A Tintelix lesson";

export default async function Image({ params }: { params: Promise<{ subject: string; slug: string }> }) {
  const { subject, slug } = await params;
  const s = getSubject(subject)!;
  const guide = subject === "dsa" ? DSA_PAGES.find((p) => p.slug === slug) : undefined;
  if (guide) return card({ eyebrow: s.title, title: guide.title, sub: "Guide" });
  const lesson = lessonFacts(subject, slug)!;
  return card({ eyebrow: s.title, title: lesson.title, sub: lesson.topic });
}
