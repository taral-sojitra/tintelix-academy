// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PRACTICE_HOME } from "./practice/events";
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

  it("tells an open session to close when clicked on the Practice page, and only there", () => {
    const sent = vi.spyOn(window, "dispatchEvent");
    path = "/practice";
    const { unmount } = render(<TopBar />);
    fireEvent.click(screen.getByRole("link", { name: "Practice" }));
    expect(sent.mock.calls.map(([e]) => e.type)).toContain(PRACTICE_HOME);
    unmount();
    sent.mockClear();
    path = "/";
    render(<TopBar />);
    fireEvent.click(screen.getByRole("link", { name: "Practice" }));
    expect(sent.mock.calls.map(([e]) => e.type)).not.toContain(PRACTICE_HOME);
    sent.mockRestore();
  });

  it("leaves the session open on a click meant for a new tab or window", () => {
    const sent = vi.spyOn(window, "dispatchEvent");
    path = "/practice";
    render(<TopBar />);
    const tab = screen.getByRole("link", { name: "Practice" });
    tab.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(tab, { ctrlKey: true });
    fireEvent.click(tab, { metaKey: true });
    fireEvent.click(tab, { shiftKey: true });
    fireEvent.click(tab, { altKey: true });
    fireEvent.click(tab, { button: 1 });
    expect(sent.mock.calls.map(([e]) => e.type)).not.toContain(PRACTICE_HOME);
    sent.mockRestore();
  });

  it("is the only current tab on /practice", () => {
    path = "/practice";
    render(<TopBar />);
    expect(current()).toEqual(["Practice"]);
  });

  it("marks no tab current on Your progress", () => {
    path = "/progress";
    render(<TopBar />);
    expect(current()).toEqual([]);
  });

  it("leaves Learn current on a diagram lesson", () => {
    path = "/system-design/caching";
    render(<TopBar />);
    expect(current()).toEqual(["Learn"]);
  });
});

describe("TopBar Design Lab tab", () => {
  it("opens Design Lab, which is current on the Lab pages and Learn isn't", () => {
    path = "/";
    render(<TopBar />);
    expect(screen.getByRole("link", { name: "Design Lab" }).getAttribute("href")).toBe("/lab");
    cleanup();
    for (const p of ["/lab", "/lab/recipe-rush"]) {
      path = p;
      const { unmount } = render(<TopBar />);
      expect(current()).toEqual(["Design Lab"]);
      unmount();
    }
  });
});
