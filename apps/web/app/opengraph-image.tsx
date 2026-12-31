import { card, CARD_SIZE, CARD_TYPE } from "./og/card";
import { HOME_TITLE, SITE_LINE } from "./site";

export const size = CARD_SIZE;
export const contentType = CARD_TYPE;
export const alt = "Tintelix: interactive, animated lessons";

/** The card every page without its own shares. */
export default function Image() {
  const title = HOME_TITLE.replace(/^Tintelix: /, "");
  return card({ title: title[0]!.toUpperCase() + title.slice(1), sub: SITE_LINE });
}
