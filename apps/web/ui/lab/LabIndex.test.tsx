// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { render, screen, waitFor, within } from "@testing-library/react";
import { recipeRush } from "@tintelix/content/lab";
import { openStore } from "@tintelix/store";
import { LabIndex } from "./LabIndex";
import { labKey } from "./saved";

describe("the Design Lab page", () => {
  it("lists every challenge with its status from this browser", async () => {
    for (const [saved, status] of [
      [null, "Not started"],
      [{ design: recipeRush.start, passed: false, touched: true }, "In progress"],
      [{ design: recipeRush.start, passed: true, touched: false }, "Passed ✓"],
    ] as const) {
      const store = openStore(new IDBFactory());
      if (saved) await store.setPref(labKey(recipeRush.id), saved);
      const { unmount } = render(<LabIndex store={store} />);
      const card = screen.getByRole("link", { name: /Recipe site: dinner rush/ });
      expect(card.getAttribute("href")).toBe("/lab/recipe-rush");
      expect(within(card).getByText("6,000 people a second open recipes at dinner time. Keep the site up and fast.")).toBeTruthy();
      expect(card.textContent).toContain("6,300 requests a second · p99 under 50 ms · at most 8 machines");
      await waitFor(() => expect(card.querySelector(".lab-badge")!.textContent).toBe(status));
      unmount();
    }
  });

  it("lists the eight challenges in module order, with the optional goals on each card, and no \"more on the way\" line", async () => {
    render(<LabIndex store={openStore(new IDBFactory())} />);
    const titles = [...document.querySelectorAll(".lab-card-title")].map((t) => t.textContent);
    expect(titles).toEqual([
      "Exam results: 10 am",
      "Payments: a machine dies",
      "Recipe site: dinner rush",
      "Delivery tracking",
      "Wallet: never show an old balance",
      "Order confirmations",
      "Public API: one client floods it",
      "Checkout: the partner slows down",
    ]);
    expect(screen.getByRole("link", { name: /Order confirmations/ }).textContent).toContain("3,000 requests a second · p99 under 35 ms · every email sent · at most 9 machines");
    expect(screen.getByRole("link", { name: /Public API/ }).getAttribute("href")).toBe("/lab/api-flood");
    expect(screen.getByRole("link", { name: /Payments: a machine dies/ }).textContent).toContain("3,600 requests a second · p99 under 35 ms · one machine down · at most 8 machines");
    expect(screen.getByRole("link", { name: /Wallet/ }).textContent).toContain("8,000 requests a second · p99 under 35 ms · fresh reads · at most 9 machines");
    expect(screen.queryByText(/on the way/)).toBeNull();
  });

  it("puts a Free build card above the challenges", async () => {
    render(<LabIndex store={openStore(new IDBFactory())} />);
    const card = screen.getByRole("link", { name: /Free build/ });
    expect(card.getAttribute("href")).toBe("/lab/build");
    expect(card.textContent).toContain("Every part, your own traffic, numbers that change as you build.");
    const first = screen.getByRole("link", { name: /Exam results/ });
    expect(card.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(card.querySelector(".lab-badge")).toBeNull();
  });
});
