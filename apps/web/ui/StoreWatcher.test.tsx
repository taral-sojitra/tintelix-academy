// @vitest-environment jsdom
import { act, render } from "@testing-library/react";
import { announceStoreChanged, STORE_CHANGED_KEY } from "./progress/changed";
import { StoreWatcher } from "./StoreWatcher";

const storageEvent = (key: string | null, newValue: string | null) => new StorageEvent("storage", { key, newValue });
const pageshow = (persisted: boolean) => Object.assign(new Event("pageshow"), { persisted });

afterEach(() => localStorage.clear());

describe("StoreWatcher", () => {
  it("reloads when another tab restores or clears progress", () => {
    const reload = vi.fn();
    render(<StoreWatcher reload={reload} />);
    act(() => void window.dispatchEvent(storageEvent("something-else", "1")));
    expect(reload).not.toHaveBeenCalled();
    act(() => void window.dispatchEvent(storageEvent(STORE_CHANGED_KEY, "123")));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reloads a page brought back from the browser's cache after progress changed", () => {
    const reload = vi.fn();
    localStorage.setItem(STORE_CHANGED_KEY, "1");
    render(<StoreWatcher reload={reload} />);
    act(() => void window.dispatchEvent(pageshow(true)));
    expect(reload).not.toHaveBeenCalled();
    localStorage.setItem(STORE_CHANGED_KEY, "2");
    act(() => void window.dispatchEvent(pageshow(false)));
    expect(reload).not.toHaveBeenCalled();
    act(() => void window.dispatchEvent(pageshow(true)));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("stops watching when it leaves", () => {
    const reload = vi.fn();
    const { unmount } = render(<StoreWatcher reload={reload} />);
    unmount();
    act(() => void window.dispatchEvent(storageEvent(STORE_CHANGED_KEY, "9")));
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("announceStoreChanged", () => {
  it("writes a new mark each time, and survives blocked storage", () => {
    announceStoreChanged();
    const first = localStorage.getItem(STORE_CHANGED_KEY);
    announceStoreChanged();
    expect(first).toBeTruthy();
    expect(localStorage.getItem(STORE_CHANGED_KEY)).not.toBe(first);
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => announceStoreChanged()).not.toThrow();
    set.mockRestore();
  });
});
