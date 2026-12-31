// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { PracticeLoader } from "./PracticeLoader";

vi.mock("./PracticeView", () => {
  throw new Error("Failed to fetch dynamically imported module");
});

describe("PracticeLoader when Practice's download fails", () => {
  it("keeps the page and offers a reload, rather than the site's whole-page error", async () => {
    render(<PracticeLoader />);
    expect(screen.getByRole("heading", { level: 1, name: "Practice" })).toBeTruthy();
    const alert = await screen.findByRole("alert", {}, { timeout: 5000 });
    expect(alert.querySelector("h2")!.textContent).toBe("Practice didn't load");
    expect(alert.textContent).toContain("Check your connection, then reload the page.");
    expect(screen.getByRole("button", { name: "Reload the page" })).toBeTruthy();
  });
});
