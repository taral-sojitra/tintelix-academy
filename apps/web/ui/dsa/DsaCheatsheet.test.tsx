// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { dsaCode, getDsaLesson } from "@tintelix/content";
import { cheatsheetCounts } from "@tintelix/dsa";
import CheatsheetPage from "../../app/[subject]/[slug]/cheatsheet/page";

describe("a DSA cheatsheet", () => {
  it("quotes the lesson's run counts on its first preset", async () => {
    const lesson = getDsaLesson("arrays-big-o")!;
    const counts = cheatsheetCounts(lesson, dsaCode["arrays-big-o"]!.algos);
    render(await CheatsheetPage({ params: Promise.resolve({ subject: "dsa", slug: "arrays-big-o" }) }));
    const card = screen.getByRole("heading", { name: "Prefix sums" }).closest("section")!;
    expect(card.textContent).not.toMatch(/\{\w+\}/);
    expect(card.textContent).toContain(`${counts.slowSteps} additions`);
    expect(card.textContent).toContain(`${counts.patternSteps} steps`);
  });

  it("lets the keyboard reach and scroll the code listing", async () => {
    render(await CheatsheetPage({ params: Promise.resolve({ subject: "dsa", slug: "binary-search" }) }));
    const code = screen.getByRole("region", { name: /^Code/ });
    expect(code.tagName).toBe("PRE");
    expect(code.tabIndex).toBe(0);
  });
});
