import { getSubject, lessonFacts } from "@tintelix/content";
import { card, CARD_SIZE, CARD_TYPE } from "../../../og/card";

export { generateStaticParams } from "./page";
export const dynamicParams = false;
export const size = CARD_SIZE;
export const contentType = CARD_TYPE;
export const alt = "A Tintelix cheatsheet";

export default async function Image({ params }: { params: Promise<{ subject: string; slug: string }> }) {
  const { subject, slug } = await params;
  const lesson = lessonFacts(subject, slug)!;
  return card({ eyebrow: `${getSubject(subject)!.title} · Cheatsheet`, title: `${lesson.topic} cheatsheet`, sub: lesson.title });
}
