// Test helpers for the guided solve card: never imported by the app.
import { fireEvent, screen } from "@testing-library/react";
import type { DsaGuidedCard } from "@tintelix/content";
import { literal } from "./literal";

export const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
/** The code block's lines as shown: each line's index in the lesson's order. */
export const shown = () => [...document.querySelectorAll<HTMLElement>(".px-guided-block li")].map((li) => Number(li.dataset.i));
/** Moves the shown block into the given order, with the Move up buttons. */
export function arrange(want: number[]) {
  for (let pass = 0; pass < want.length; pass++)
    for (let k = 1; k < want.length; k++) {
      const now = shown();
      if (want.indexOf(now[k]!) < want.indexOf(now[k - 1]!)) fireEvent.click(document.querySelectorAll<HTMLElement>(".px-guided-block li")[k]!.querySelector("button.px-up")!);
    }
}
/** Answers the first five checkpoints right, in the given language, leaving the card on Code. */
export function throughPattern(c: DsaGuidedCard, lang: "ts" | "py" = "ts") {
  click(c.restate.options[c.restate.answer]!);
  click("Next step");
  for (const a of c.clarify.answer) click(c.clarify.options[a]!);
  click("Check");
  click("Next step");
  click(literal(c.edge.options[0], lang));
  click("Next step");
  click(c.brute.options[c.brute.answer]!);
  click("Next step");
  click(c.pattern.options[0]!);
  click("Next step");
}
/** Answers all seven checkpoints right, in TypeScript. */
export function answerRight(c: DsaGuidedCard) {
  throughPattern(c);
  arrange(c.code.ts.lines.slice(c.code.ts.from - 1, c.code.ts.to).map((_, i) => i));
  click("Check");
  click("Next step");
  click(literal(c.test.options[0], "ts"));
}
