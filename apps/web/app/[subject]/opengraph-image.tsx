import { getSubject } from "@tintelix/content";
import { card, CARD_SIZE, CARD_TYPE } from "../og/card";

export { generateStaticParams } from "./page";
export const dynamicParams = false;
export const size = CARD_SIZE;
export const contentType = CARD_TYPE;
export const alt = "A Tintelix subject";

export default async function Image({ params }: { params: Promise<{ subject: string }> }) {
  const s = getSubject((await params).subject)!;
  return card({ eyebrow: "Subject", title: s.title, sub: s.blurb });
}
