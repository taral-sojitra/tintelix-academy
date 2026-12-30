// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { fireEvent, render, screen } from "@testing-library/react";
import { openStore } from "@tintelix/store";
import { vi } from "vitest";
import { toSessionCard } from "./data";
import { ReviewSession } from "./ReviewSession";

// The bug card's and the guided card's code fail to load: offline, a flaky phone, or a deploy that replaced the files.
vi.mock("./DsaBugCard", () => {
  throw new Error("Failed to load chunk");
});
vi.mock("./DsaGuidedCard", () => {
  throw new Error("Failed to load chunk");
});

describe("a review session whose bug or guided card can't load", () => {
  for (const id of ["q:bug-two-pointers", "q:guided-two-pointers"])
    it(`says so for ${id} and offers Skip, which moves on and marks nothing`, async () => {
      const store = openStore(new IDBFactory());
      render(<ReviewSession cards={[toSessionCard(id)!, toSessionCard("q:latency-which-number")!]} store={store} now={() => new Date(2026, 11, 30, 10)} onExit={() => {}} />);
      expect(await screen.findByText("This card couldn't load. Check your connection, or skip it for now.", undefined, { timeout: 10000 })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Skip this card" }));
      expect(await screen.findByText("Card 2 of 2")).toBeTruthy();
      expect(await store.allAttempts()).toEqual([]);
    });
});
