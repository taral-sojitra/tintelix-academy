import { getLabChallenge } from "@tintelix/content/lab";
import { card, CARD_SIZE, CARD_TYPE } from "../../og/card";

export { generateStaticParams } from "./page";
export const dynamicParams = false;
export const size = CARD_SIZE;
export const contentType = CARD_TYPE;
export const alt = "A Tintelix Design Lab challenge";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const c = getLabChallenge((await params).id)!;
  return card({ eyebrow: "Design Lab", title: c.title, sub: c.oneLine });
}
