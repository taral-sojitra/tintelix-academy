// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { fireEvent, render, screen } from "@testing-library/react";
import { openStore } from "@tintelix/store";
import { vi } from "vitest";
import { toSessionCard } from "./data";
import { ReviewSession } from "./ReviewSession";

// The DSA card's code fails to load: offline, a flaky phone, or a deploy that replaced the file mid-session.
vi.mock("./DsaFrameCard", () => {
  throw new Error("Failed to load chunk");
});

describe("a review session whose DSA card can't load", () => {
  it("says so and offers Skip, which moves on and marks nothing", async () => {
    const store = openStore(new IDBFactory());
    const cards = [toSessionCard("learn:dsa-two-pointers/inward")!, toSessionCard("q:latency-which-number")!];
    render(<ReviewSession cards={cards} store={store} now={() => new Date(2026, 11, 30, 10)} onExit={() => {}} />);
    expect(await screen.findByText("This card couldn't load. Check your connection, or skip it for now.", undefined, { timeout: 10000 })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Skip this card" }));
    expect(await screen.findByText("Card 2 of 2")).toBeTruthy();
    expect(await store.allAttempts()).toEqual([]);
  });
});
