// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { render, screen } from "@testing-library/react";
import { openStore } from "@tintelix/store";
import { DueCard } from "./DueCard";

const now = new Date(2026, 11, 27, 10);

describe("Home's Due today card", () => {
  it("stays hidden when nothing is due, or storage is blocked", async () => {
    const { container } = render(<DueCard store={openStore(new IDBFactory())} now={now} />);
    const blocked = render(<DueCard store={openStore(null)} now={now} />);
    await new Promise((r) => setTimeout(r, 50));
    expect(container.textContent).toBe("");
    expect(blocked.container.textContent).toBe("");
  });

  it("counts the cards to review and links to Practice", async () => {
    const store = openStore(new IDBFactory());
    await store.saveStep("latency-percentiles", 5, 6);
    render(<DueCard store={store} now={now} />);
    expect(await screen.findByText("3 cards to review")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Review now/ }).getAttribute("href")).toBe("/practice");
  });
});
