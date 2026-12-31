// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { evaluate, orderEmails, apiFlood } from "@tintelix/content/lab";
import { openStore, type Store } from "@tintelix/store";
import { FREE_START, FREE_TRAFFIC, loadFree, writeFree } from "./free";
import { FreeView, type FreeLocation } from "./FreeView";
import { HowNumbers } from "./HowNumbers";
import { encodeShare } from "./share";

vi.mock("./HowNumbers", async (importOriginal) => {
  const m = await importOriginal<typeof import("./HowNumbers")>();
  return { HowNumbers: vi.fn(m.HowNumbers) };
});

vi.mock("@tintelix/content/lab", async (importOriginal) => {
  const m = await importOriginal<typeof import("@tintelix/content/lab")>();
  return { ...m, evaluate: vi.fn(m.evaluate) };
});

let store: Store;
beforeEach(() => {
  store = openStore(new IDBFactory());
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function fakeLocation(hash = "") {
  let h = hash;
  const loc = {
    cleared: 0,
    hash: () => h,
    clear: () => {
      h = "";
      loc.cleared++;
    },
    base: () => "https://tintelix.test/lab/build",
    set: (x: string) => {
      h = x;
    },
  };
  return loc as FreeLocation & { cleared: number; set: (x: string) => void };
}

const view = (loc: FreeLocation = fakeLocation(), s: Store = store) => render(<FreeView store={s} reducedMotion location={loc} />);
const mine = () => screen.getByRole("group", { name: "Your design" });
const box = (id: string) => mine().querySelector<HTMLElement>(`.lab-box[data-part="${id}"]`);
const kinds = () => [...mine().querySelectorAll(".lab-box")].map((b) => b.getAttribute("data-part")).sort();
// Ready shows on the page a beat before React runs the effects that listen for link changes; the timer lets them run.
const loaded = async () => {
  await waitFor(() => expect(document.querySelector(".lab-ready")).toBeTruthy());
  await act(() => new Promise<void>((r) => setTimeout(r, 0)));
};
const results = () => screen.getByRole("region", { name: "Results" }).textContent ?? "";
const add = (name: string) => fireEvent.click(within(screen.getByRole("group", { name: "Add a part" })).getByRole("button", { name }));
const pick = (id: string) => fireEvent.click(box(id)!);
const sendTo = (name: string) => fireEvent.click(within(screen.getByRole("group", { name: "Sends requests to" })).getByRole("button", { name }));
const slider = (name: string) => screen.getByRole("slider", { name }) as HTMLInputElement;
const balance = () => {
  add("Load balancer");
  pick("users");
  sendTo("Load balancer");
  pick("lb");
  sendTo("App server");
  pick("app");
  fireEvent.click(screen.getByRole("button", { name: "More app servers" }));
};
const shared = encodeShare({ design: orderEmails.reference, traffic: orderEmails.traffic });

describe("free build", () => {
  it("starts from Users → App server → Database with the default traffic, and shows numbers at once", async () => {
    view();
    await loaded();
    expect(kinds()).toEqual(["app", "db", "users"]);
    expect(slider("Reads a second").getAttribute("aria-valuetext")).toBe("2,000 a second");
    expect(results()).toMatch(/Serves [\d,]+ of 2,200 a second/);
    expect(results()).toContain("Overloaded: App server");
    expect(screen.queryByRole("button", { name: "Run load" })).toBeNull();
    expect(results()).not.toMatch(/[✓✗]/);
  });

  it("re-runs as you build and as traffic changes", async () => {
    view();
    await loaded();
    balance();
    expect(results()).toContain("Serves 2,200 of 2,200 a second");
    expect(results()).toContain("4 machines");
    fireEvent.change(slider("Reads a second"), { target: { value: "18" } });
    expect(results()).toMatch(/Serves [\d,]+ of 50,200 a second/);
    fireEvent.click(screen.getByRole("button", { name: "Every write sends an email" }));
    expect(results()).toMatch(/email/);
  });

  it("doesn't re-run while a box is dragged", async () => {
    view();
    await loaded();
    const calls = () => vi.mocked(evaluate).mock.calls.length;
    pick("app");
    const before = calls();
    const left = box("app")!.style.left;
    fireEvent.keyDown(box("app")!, { key: "ArrowRight" });
    expect(box("app")!.style.left).not.toBe(left);
    expect(calls()).toBe(before);
    fireEvent.click(screen.getByRole("button", { name: "More app servers" }));
    expect(calls()).toBe(before + 1);
  });

  it("saves and reloads the design and traffic", async () => {
    const a = view();
    await loaded();
    balance();
    fireEvent.change(slider("Writes a second"), { target: { value: "0" } });
    await waitFor(async () => expect((await loadFree(store))?.traffic.writes).toBe(0));
    a.unmount();
    view();
    await loaded();
    expect(kinds()).toEqual(["app", "db", "lb", "users"]);
    expect(slider("Writes a second").getAttribute("aria-valuetext")).toBe("0 a second");
  });

  it("starts over", async () => {
    view();
    await loaded();
    expect((screen.getByRole("button", { name: "Start over" }) as HTMLButtonElement).disabled).toBe(true);
    balance();
    fireEvent.click(screen.getByRole("button", { name: "Every write sends an email" }));
    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    fireEvent.click(within(document.querySelector(".lab-confirm")!).getByRole("button", { name: "Start over" }));
    expect(kinds()).toEqual(["app", "db", "users"]);
    expect(screen.getByRole("button", { name: "Every write sends an email" }).getAttribute("aria-pressed")).toBe("false");
    await waitFor(async () => expect(await loadFree(store)).toEqual({ design: FREE_START, traffic: FREE_TRAFFIC }));
  });

  it("copies a link that opens the same design", async () => {
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const a = view();
    await loaded();
    balance();
    fireEvent.click(screen.getByRole("button", { name: "Every write sends an email" }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy link" })));
    expect(screen.getByText("Link copied")).toBeTruthy();
    const url = writeText.mock.calls[0]![0] as string;
    expect(url.startsWith("https://tintelix.test/lab/build#v1~r2000w200h80e40~")).toBe(true);
    a.unmount();
    view(fakeLocation(url.slice(url.indexOf("#"))), openStore(new IDBFactory()));
    await loaded();
    expect(kinds()).toEqual(["app", "db", "lb", "users"]);
    expect(screen.getByRole("button", { name: "Every write sends an email" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("shows the link to copy by hand when the clipboard refuses", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => Promise.reject(new Error("no")) }, configurable: true });
    view();
    await loaded();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy link" })));
    const field = screen.getByRole("textbox", { name: "Copy this link" }) as HTMLInputElement;
    expect(field.value).toBe(`https://tintelix.test/lab/build#${encodeShare({ design: FREE_START, traffic: FREE_TRAFFIC })}`);
    expect(screen.queryByText("Link copied")).toBeNull();
  });

  it("opens a shared link straight away when there's no save of your own", async () => {
    const loc = fakeLocation(`#${shared}`);
    view(loc);
    await loaded();
    expect(kinds()).toEqual(["app", "db", "lb", "queue", "users", "workers"]);
    expect(screen.queryByRole("group", { name: "Shared design" })).toBeNull();
    expect(loc.cleared).toBe(1);
    await waitFor(async () => expect((await loadFree(store))?.traffic).toEqual(orderEmails.traffic));
  });

  it("asks before replacing your design, and keeps yours or opens the shared one", async () => {
    await writeFree(store, { design: apiFlood.reference, traffic: apiFlood.traffic });
    // The save arrives late: nothing may be decided before it does.
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow = { ...store, getPref: async <T,>(k: string, d: T) => (await gate, store.getPref<T>(k, d)) } as Store;
    const loc = fakeLocation(`#${shared}`);
    const a = view(loc, slow);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("group", { name: "Shared design" })).toBeNull();
    expect(loc.cleared).toBe(0);
    release();
    await loaded();
    const ask = screen.getByRole("group", { name: "Shared design" });
    expect(ask.textContent).toContain("Open the shared design? It replaces the one on your canvas.");
    await waitFor(() => expect(document.activeElement).toBe(within(ask).getByRole("button", { name: "Open it" })));
    expect(kinds()).toEqual(["app", "db", "gateway", "users"]);
    expect(loc.cleared).toBe(1);
    fireEvent.click(within(ask).getByRole("button", { name: "Keep mine" }));
    expect(screen.queryByRole("group", { name: "Shared design" })).toBeNull();
    expect(kinds()).toEqual(["app", "db", "gateway", "users"]);
    expect((await loadFree(store))?.traffic).toEqual(apiFlood.traffic);
    // A link pasted into the open page asks the same way; this time it's opened.
    loc.set(`#${shared}`);
    act(() => void window.dispatchEvent(new HashChangeEvent("hashchange")));
    fireEvent.click(within(screen.getByRole("group", { name: "Shared design" })).getByRole("button", { name: "Open it" }));
    expect(kinds()).toEqual(["app", "db", "lb", "queue", "users", "workers"]);
    expect(loc.cleared).toBe(2);
    await waitFor(async () => expect((await loadFree(store))?.traffic).toEqual(orderEmails.traffic));
    a.unmount();
  });

  it("opens a link to the same design without asking", async () => {
    await writeFree(store, { design: orderEmails.reference, traffic: orderEmails.traffic });
    const loc = fakeLocation(`#${shared}`);
    view(loc);
    await loaded();
    expect(screen.queryByRole("group", { name: "Shared design" })).toBeNull();
    expect(loc.cleared).toBe(1);
  });

  it("says a broken link couldn't be read and shows your own design", async () => {
    await writeFree(store, { design: apiFlood.reference, traffic: apiFlood.traffic });
    const loc = fakeLocation("#v1~nonsense");
    view(loc);
    await loaded();
    expect(screen.getByText("This link's design couldn't be read, so here's your own.")).toBeTruthy();
    expect(kinds()).toEqual(["app", "db", "gateway", "users"]);
    expect(loc.cleared).toBe(1);
  });

  it("announces one short line once changes settle", async () => {
    view();
    await loaded();
    balance();
    await waitFor(() => expect(document.querySelector(".sr-only[role=status]")!.textContent).toMatch(/^Serves 2,200 of 2,200 a second, p99 \d+ ms, 4 machines$/), { timeout: 2000 });
  });

  const refuseClipboard = () => Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => Promise.reject(new Error("no")) }, configurable: true });

  it("selects the hand-copy link once, even while the dots run, and keeps it up to date", async () => {
    refuseClipboard();
    render(<FreeView store={store} reducedMotion={false} location={fakeLocation()} />);
    await loaded();
    const select = vi.spyOn(HTMLInputElement.prototype, "select");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy link" })));
    await new Promise((r) => setTimeout(r, 400));
    expect(select).toHaveBeenCalledTimes(1);
    fireEvent.change(slider("Reads a second"), { target: { value: "0" } });
    const field = screen.getByRole("textbox", { name: "Copy this link" }) as HTMLInputElement;
    expect(field.value).toBe(`https://tintelix.test/lab/build#${encodeShare({ design: FREE_START, traffic: { ...FREE_TRAFFIC, reads: 100 } })}`);
  });

  it("redraws only the canvas as the dots move", async () => {
    render(<FreeView store={store} reducedMotion={false} location={fakeLocation()} />);
    await loaded();
    await act(() => new Promise((r) => setTimeout(r, 100)));
    expect(document.querySelectorAll(".lab-dot").length).toBeGreaterThan(0);
    const before = vi.mocked(HowNumbers).mock.calls.length;
    // Outside act, so each animation frame commits on its own, as in a browser.
    await new Promise((r) => setTimeout(r, 500));
    expect(vi.mocked(HowNumbers).mock.calls.length - before).toBeLessThanOrEqual(1);
  });

  it("leaves other fragments alone, like the skip link's", async () => {
    const loc = fakeLocation("#main");
    view(loc);
    await loaded();
    loc.set("#main");
    act(() => void window.dispatchEvent(new HashChangeEvent("hashchange")));
    expect(screen.queryByText(/couldn't be read/)).toBeNull();
    expect(loc.cleared).toBe(0);
    // A malformed share code still says so.
    loc.set("#v2~r1w1h0~u.0.0~");
    act(() => void window.dispatchEvent(new HashChangeEvent("hashchange")));
    expect(screen.getByText("This link's design couldn't be read, so here's your own.")).toBeTruthy();
  });

  it("reads the question out with its buttons, moves focus on after it, and keeps notices in live regions", async () => {
    await writeFree(store, { design: apiFlood.reference, traffic: apiFlood.traffic });
    expect(document.querySelector(".lab-notices[role=status]")).toBeNull();
    view(fakeLocation(`#${shared}`));
    expect(document.querySelector(".lab-notices[role=status]")).toBeTruthy();
    expect(document.querySelector(".lab-copied[role=status]")!.textContent).toBe("");
    await loaded();
    const ask = screen.getByRole("group", { name: "Shared design" });
    const open = within(ask).getByRole("button", { name: "Open it" });
    expect(document.getElementById(open.getAttribute("aria-describedby")!)!.textContent).toBe("Open the shared design? It replaces the one on your canvas.");
    await waitFor(() => expect(document.activeElement).toBe(open));
    fireEvent.click(within(ask).getByRole("button", { name: "Keep mine" }));
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Free build" }));
  });

  it("asks when only the boxes have moved", async () => {
    const moved = { ...orderEmails.reference, parts: orderEmails.reference.parts.map((p) => (p.kind === "workers" ? { ...p, x: 500, y: 20 } : p)) };
    await writeFree(store, { design: moved, traffic: orderEmails.traffic });
    view(fakeLocation(`#${shared}`));
    await loaded();
    expect(screen.getByRole("group", { name: "Shared design" })).toBeTruthy();
  });

  it("doesn't ask when the extras were switched on in another order", async () => {
    const loc = fakeLocation();
    view(loc);
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "One client floods it" }));
    fireEvent.click(screen.getByRole("button", { name: "Every write sends an email" }));
    loc.set(`#${encodeShare({ design: FREE_START, traffic: { ...FREE_TRAFFIC, job: { ms: 40, noun: "email" }, flood: 20000 } })}`);
    act(() => void window.dispatchEvent(new HashChangeEvent("hashchange")));
    expect(screen.queryByRole("group", { name: "Shared design" })).toBeNull();
    expect(loc.cleared).toBe(1);
  });

  it("treats a #v1%7E… address as a share link", async () => {
    const loc = fakeLocation(`#${shared.replace(/~/g, "%7E")}`);
    view(loc);
    await loaded();
    expect(kinds()).toEqual(["app", "db", "lb", "queue", "users", "workers"]);
    expect(loc.cleared).toBe(1);
  });

  it("ignores edits until the save has loaded", async () => {
    await writeFree(store, { design: FREE_START, traffic: { ...FREE_TRAFFIC, reads: 5000 } });
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow = { ...store, getPref: <T,>(k: string, d: T) => gate.then(() => store.getPref<T>(k, d)) } as Store;
    view(fakeLocation(), slow);
    expect(document.querySelector(".lab-free-edit")!.hasAttribute("inert")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Every write sends an email" }));
    release();
    await loaded();
    expect(document.querySelector(".lab-free-edit")!.hasAttribute("inert")).toBe(false);
    expect(slider("Reads a second").getAttribute("aria-valuetext")).toBe("5,000 a second");
    expect(screen.getByRole("button", { name: "Every write sends an email" }).getAttribute("aria-pressed")).toBe("false");
    expect((await loadFree(store))?.traffic.job).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "Every write sends an email" }));
    expect(screen.getByRole("button", { name: "Every write sends an email" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("drops the leftover copy when the page comes back from the back-forward cache", async () => {
    localStorage.clear();
    localStorage.setItem("lab-stash:free", JSON.stringify({ design: FREE_START, traffic: FREE_TRAFFIC }));
    // Opening the page uses the copy and removes it; a copy left by a later pagehide goes on a restore with nothing waiting.
    view();
    await loaded();
    localStorage.setItem("lab-stash:free", JSON.stringify({ design: FREE_START, traffic: { ...FREE_TRAFFIC, reads: 100 } }));
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    expect(localStorage.getItem("lab-stash:free")).toBeNull();
  });

  it("saves once when a dragged box is let go", async () => {
    let writes = 0;
    const counted = { ...store, setPref: <T,>(k: string, v: T) => (writes++, store.setPref(k, v)) } as Store;
    view(fakeLocation(), counted);
    await loaded();
    const app = box("app")!;
    const before = writes;
    act(() => {
      fireEvent.pointerDown(app, { pointerId: 1, clientX: 100, clientY: 100, button: 0 });
      fireEvent.pointerMove(app, { pointerId: 1, clientX: 140, clientY: 120 });
      fireEvent.pointerMove(app, { pointerId: 1, clientX: 180, clientY: 140 });
      fireEvent.pointerMove(app, { pointerId: 1, clientX: 220, clientY: 160 });
    });
    expect(writes).toBe(before);
    expect(box("app")!.style.left).not.toBe(`${FREE_START.parts.find((p) => p.id === "app")!.x}px`);
    act(() => void fireEvent.pointerUp(app, { pointerId: 1, clientX: 220, clientY: 160 }));
    expect(writes).toBe(before + 1);
  });

  it("stops the Link copied timer when the page is left", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => {} }, configurable: true });
    const page = view();
    await loaded();
    await new Promise((r) => setTimeout(r, 600));
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy link" })));
      expect(screen.getByText("Link copied")).toBeTruthy();
      expect(vi.getTimerCount()).toBeGreaterThan(0);
      page.unmount();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the leftover copy on a back-forward restore while a save is still on its way", async () => {
    localStorage.clear();
    let finish!: () => void;
    const held = { ...store, setPref: <T,>(k: string, v: T) => new Promise<void>((r) => (finish = () => void store.setPref(k, v).then(r))) } as Store;
    view(fakeLocation(), held);
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Every write sends an email" }));
    window.dispatchEvent(new Event("pagehide"));
    expect(localStorage.getItem("lab-stash:free")).not.toBeNull();
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    expect(localStorage.getItem("lab-stash:free")).not.toBeNull();
    await act(async () => finish());
    await waitFor(() => expect(localStorage.getItem("lab-stash:free")).toBeNull());
  });

  it("takes edits once loaded even when nothing can be kept", async () => {
    view(fakeLocation(), { ...store, available: async () => false } as Store);
    await loaded();
    expect(screen.getByText("Your design won't be kept in this browser.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Every write sends an email" }));
    expect(screen.getByRole("button", { name: "Every write sends an email" }).getAttribute("aria-pressed")).toBe("true");
  });
});

