// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DsaLessonView } from "./DsaLessonView";

const scene = (c: HTMLElement) => c.querySelector<HTMLElement>(".dsa-scene")!;
const track = (c: HTMLElement, i: number) => c.querySelectorAll<HTMLButtonElement>(".track .st")[i]!;
const faster = () => {
  fireEvent.click(screen.getByRole("button", { name: "Playback speed 1×" }));
  fireEvent.click(screen.getByRole("button", { name: "Playback speed 1.5×" }));
};

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("DsaLessonView, from the independent review", () => {
  it("restarts a step that shares its run and frames with the one before, so BST's Search still asks its question", async () => {
    const { container } = render(<DsaLessonView slug="binary-search-trees" />);
    await waitFor(() => expect(scene(container).dataset.ready).toBe("true"));
    faster();
    fireEvent.click(track(container, 3));
    await waitFor(() => screen.getByRole("button", { name: "Replay" }), { timeout: 30000 });
    fireEvent.click(track(container, 2));
    await waitFor(() => expect(container.querySelector(".dsa-predict.ask")).not.toBeNull(), { timeout: 30000 });
  }, 90000);

  it("starts the input form with the step's own preset", async () => {
    const { container } = render(<DsaLessonView slug="hashing" />);
    await waitFor(() => expect(scene(container).dataset.ready).toBe("true"));
    fireEvent.click(track(container, 5));
    expect(container.querySelector<HTMLInputElement>(".dsa-form input[name='nums']")!.value).toBe("1, 2, 1, 2, 1");
  });

  it("leaves Space to a focused button instead of toggling playback", async () => {
    const { container } = render(<DsaLessonView slug="hashing" />);
    await waitFor(() => expect(scene(container).dataset.ready).toBe("true"));
    screen.getByRole("button", { name: "Pause" });
    const next = container.querySelector<HTMLButtonElement>(".nav-btns .btn.primary")!;
    next.focus();
    fireEvent.keyDown(next, { key: " " });
    expect(screen.queryByRole("button", { name: "Pause" })).not.toBeNull();
  });

  it("still opens when the address ends in a broken escape like #100%", async () => {
    window.history.replaceState(null, "", "/#100%");
    const { container } = render(<DsaLessonView slug="hashing" />);
    await waitFor(() => expect(scene(container).dataset.ready).toBe("true"));
  });

  it("keeps controls focusable while a prediction waits: they're marked unavailable, not disabled", async () => {
    const { container } = render(<DsaLessonView slug="hashing" />);
    await waitFor(() => expect(scene(container).dataset.ready).toBe("true"));
    faster();
    fireEvent.click(track(container, 2));
    await waitFor(() => expect(container.querySelector(".dsa-predict.ask")).not.toBeNull(), { timeout: 30000 });
    const play = container.querySelector<HTMLButtonElement>(".dsa-bar .ctrl.primary")!;
    const next = container.querySelector<HTMLButtonElement>(".nav-btns .btn.primary")!;
    for (const b of [play, next]) {
      expect(b.disabled).toBe(false);
      expect(b.getAttribute("aria-disabled")).toBe("true");
    }
    fireEvent.click(next);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Keys land in buckets");
  }, 60000);
});
