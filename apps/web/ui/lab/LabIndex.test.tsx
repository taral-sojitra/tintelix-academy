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
});
