// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { WhichPattern } from "./WhichPattern";

describe("WhichPattern's answers so far", () => {
  it("gives each answer a compact Change button: an icon, with the word kept for wide screens and screen readers", () => {
    const { container } = render(<WhichPattern />);
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    const item = container.querySelector(".which-trail li")!;
    const change = item.querySelector("button")!;
    expect(change.classList.contains("which-change")).toBe(true);
    expect(change.querySelector("svg")).not.toBeNull();
    expect(change.querySelector(".lbl")!.textContent).toBe("Change");
    fireEvent.click(change);
    expect(container.querySelector(".which-trail")).toBeNull();
  });
});
