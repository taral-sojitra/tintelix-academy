// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { lessonSummaries, subjects } from "@tintelix/content";
import CheatsheetsPage from "../app/cheatsheets/page";

describe("the Cheatsheets page", () => {
  it("links every open lesson's cheatsheet once, under its home subject, and nothing that isn't open", () => {
    const { container } = render(<CheatsheetsPage />);
    const open = subjects.flatMap((s) => lessonSummaries(s.id).filter((l) => l.available && l.home === s.id));
    const links = [...container.querySelectorAll<HTMLAnchorElement>("a.sheet-link")].map((a) => a.getAttribute("href"));
    expect(links).toEqual(open.map((l) => `${l.href}/cheatsheet`));
    expect(new Set(links).size).toBe(links.length);
  });

  it("puts the DSA pattern cheatsheet first in its subject", () => {
    render(<CheatsheetsPage />);
    const dsa = screen.getByRole("heading", { level: 2, name: "DSA" }).closest("section")!;
    expect(dsa.querySelector("a")!.getAttribute("href")).toBe("/dsa/patterns");
  });
});
