// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { render, screen } from "@testing-library/react";
import { openStore } from "@tintelix/store";
import { vi } from "vitest";
import { toSessionCard } from "./data";
import { ReviewSession } from "./ReviewSession";

// The DSA cards' code still on its way: on a slow phone this is what shows.
vi.mock("./DsaFrameCard", () => new Promise(() => {}));
vi.mock("./DsaBugCard", () => new Promise(() => {}));

describe("a review session while a DSA card's code loads", () => {
  const now = () => new Date(2026, 11, 30, 10);

  it("announces that the run is loading", () => {
    render(<ReviewSession cards={[toSessionCard("learn:dsa-two-pointers/inward")!]} store={openStore(new IDBFactory())} now={now} onExit={() => {}} />);
    expect(screen.getByRole("status").textContent).toBe("Loading the run…");
  });

  it("announces that the code is loading", () => {
    render(<ReviewSession cards={[toSessionCard("q:bug-two-pointers")!]} store={openStore(new IDBFactory())} now={now} onExit={() => {}} />);
    expect(screen.getByRole("status").textContent).toBe("Loading the code…");
  });
});
