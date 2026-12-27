// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { TopBar } from "./TopBar";

let path = "/";
vi.mock("next/navigation", () => ({ usePathname: () => path }));

const current = () => screen.getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "page").map((a) => a.textContent);

describe("TopBar Cheatsheets tab", () => {
  it("opens the cheatsheets index", () => {
    render(<TopBar />);
    expect(screen.getByRole("link", { name: "Cheatsheets" }).getAttribute("href")).toBe("/cheatsheets");
  });

  it.each([["/cheatsheets"], ["/sql/select/cheatsheet"], ["/dsa/patterns"]])("is the current tab on %s, and Learn isn't", (p) => {
    path = p;
    render(<TopBar />);
    expect(current()).toEqual(["Cheatsheets"]);
  });

  it("leaves Learn current on a lesson", () => {
    path = "/dsa/hashing";
    render(<TopBar />);
    expect(current()).toEqual(["Learn"]);
  });
});

describe("TopBar Practice tab", () => {
  it("opens the Practice page", () => {
    path = "/";
    render(<TopBar />);
    expect(screen.getByRole("link", { name: "Practice" }).getAttribute("href")).toBe("/practice");
  });

  it("is the only current tab on /practice", () => {
    path = "/practice";
    render(<TopBar />);
    expect(current()).toEqual(["Practice"]);
  });

  it("leaves Learn current on a diagram lesson", () => {
    path = "/system-design/caching";
    render(<TopBar />);
    expect(current()).toEqual(["Learn"]);
  });
});
