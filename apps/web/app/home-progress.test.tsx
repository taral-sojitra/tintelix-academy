// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { render, screen } from "@testing-library/react";
import Home from "./page";

describe("Home", () => {
  it("ends with where progress is kept", () => {
    const { container } = render(<Home />);
    const link = screen.getByRole("link", { name: "Back it up or move it" });
    expect(link.getAttribute("href")).toBe("/progress");
    expect(link.closest("p")!.textContent).toBe("Your progress is saved in this browser. Back it up or move it");
    expect(container.querySelector("main")!.lastElementChild).toBe(link.closest("p"));
  });
});
