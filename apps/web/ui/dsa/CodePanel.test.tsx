// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import type { Listing } from "@tintelix/dsa";
import { CodePanel } from "./CodePanel";

const listing = (n: number): Listing => ({ lines: Array.from({ length: n }, (_, i) => `line ${i + 1}`), sites: {}, changed: [] }) as unknown as Listing;
const near = (c: HTMLElement) => [...c.querySelectorAll<HTMLLIElement>(".dsa-code-body li:not(.far)")].map((li) => li.dataset.n);

describe("CodePanel on phones", () => {
  it("marks every line more than four away from the running line, so a phone shows the nine around it", () => {
    const { container } = render(<CodePanel listing={listing(20)} lit={[10]} lang="ts" onLang={() => {}} />);
    expect(near(container)).toEqual(["6", "7", "8", "9", "10", "11", "12", "13", "14"]);
  });

  it("keeps the nine lines around a run of lit lines, and the first nine when nothing is lit", () => {
    const { container, rerender } = render(<CodePanel listing={listing(20)} lit={[1, 2]} lang="ts" onLang={() => {}} />);
    expect(near(container)).toEqual(["1", "2", "3", "4", "5", "6"]);
    rerender(<CodePanel listing={listing(20)} lit={[]} lang="ts" onLang={() => {}} />);
    expect(near(container)).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
  });

  it("unfolds every line when asked, and has nothing to unfold for a short listing", () => {
    const { container, rerender } = render(<CodePanel listing={listing(20)} lit={[10]} lang="ts" onLang={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Show all 20 lines" }));
    expect(container.querySelector(".dsa-code")!.classList.contains("all")).toBe(true);
    expect(screen.getByRole("button", { name: "Show the lines around the running one" })).toBeTruthy();
    rerender(<CodePanel listing={listing(8)} lit={[3]} lang="ts" onLang={() => {}} />);
    expect(container.querySelector(".dsa-code-fold")).toBeNull();
  });
});

describe("CodePanel during a prediction", () => {
  it("covers the code until the learner answers or chooses to look", () => {
    const reveal = vi.fn();
    const { container, rerender } = render(<CodePanel listing={listing(12)} lit={[5]} lang="ts" onLang={() => {}} covered onReveal={reveal} />);
    const body = container.querySelector<HTMLElement>(".dsa-code-body")!;
    expect(body.hasAttribute("inert")).toBe(true);
    expect(container.querySelector(".dsa-code-body li.lit")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show the code" }));
    expect(reveal).toHaveBeenCalledOnce();
    rerender(<CodePanel listing={listing(12)} lit={[5]} lang="ts" onLang={() => {}} />);
    expect(body.hasAttribute("inert")).toBe(false);
    expect(screen.queryByRole("button", { name: "Show the code" })).toBeNull();
    expect(container.querySelector<HTMLLIElement>(".dsa-code-body li.lit")!.dataset.n).toBe("5");
  });
});

describe("CodePanel when the code is shown", () => {
  it("scrolls to the lit line once covered code is revealed", () => {
    // jsdom lays nothing out: the lit line sits 300 px down the box.
    const rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return { top: this.classList.contains("lit") ? 300 : 0, height: 0, width: 0, left: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON() {} } as DOMRect;
    });
    // The cards pass the listing's own array for the lit line, the same one before and after the reveal.
    const lit = [30];
    const long = listing(40);
    const { container, rerender } = render(<CodePanel listing={long} lit={lit} lang="ts" onLang={() => {}} covered />);
    const box = container.querySelector<HTMLElement>(".dsa-code-body")!;
    expect(box.scrollTop).toBe(0);
    rerender(<CodePanel listing={long} lit={lit} lang="ts" onLang={() => {}} covered={false} />);
    expect(box.scrollTop).toBe(300);
    rect.mockRestore();
  });

  it("can be reached and scrolled with the keyboard", () => {
    render(<CodePanel listing={listing(20)} lit={[1]} lang="ts" onLang={() => {}} />);
    const scroller = screen.getByRole("region", { name: "Code listing" });
    expect(scroller.tabIndex).toBe(0);
    expect(scroller.querySelector("ol")).toBeTruthy();
  });
});
