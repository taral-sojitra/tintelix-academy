// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SearchDoc } from "@tintelix/content/search";
import { prepareIndex } from "./match";
import { fetchDocs, forgetIndex } from "./index-cache";
import { SearchButton } from "./SearchButton";
import { SearchDialog } from "./SearchDialog";

const push = vi.fn();
const nav = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname, useRouter: () => ({ push }) }));
// The real link, with the props each result gives it kept for a look.
const linkProps = vi.hoisted(() => [] as Record<string, unknown>[]);
vi.mock("next/link", async (importOriginal) => {
  const { createElement } = await import("react");
  const real = ((await importOriginal()) as { default: React.ComponentType<Record<string, unknown>> }).default;
  return {
    default: (props: Record<string, unknown>) => {
      linkProps.push(props);
      return createElement(real, props);
    },
  };
});

const DOCS: SearchDoc[] = [
  { id: "lesson:caching", kind: "lesson", name: "Caching", subtitle: "Survive the flash sale", where: "System Design › Speed", href: "/system-design/caching", summary: "Keep hot data close so the database rests.", sheetHref: "/system-design/caching/cheatsheet", sheet: [{ heading: "Hit rate", lines: ["A 90% hit rate sends one read in ten to the database."] }] },
  { id: "lesson:cdn", kind: "lesson", name: "CDN", where: "System Design › Speed", href: "/system-design/cdn", summary: "Serve files from near the user; caching at the edge.", sheetHref: "/system-design/cdn/cheatsheet", sheet: [{ heading: "Edges", lines: ["An edge keeps a file."] }] },
  { id: "page:practice", kind: "page", name: "Practice", where: "Tintelix", href: "/practice", summary: "Questions come back." },
];
const ready = () => Promise.resolve(prepareIndex(DOCS));

beforeEach(() => {
  push.mockReset();
  forgetIndex();
  nav.pathname = "/";
  linkProps.length = 0;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const dialog = () => screen.queryByRole("dialog", { name: "Search" });
const box = () => screen.getByRole("combobox", { name: "Search lessons, cheatsheets and challenges" }) as HTMLInputElement;
const type = (q: string) => fireEvent.change(box(), { target: { value: q } });
const options = () => screen.queryAllByRole("option");
const mockFetch = () => {
  const f = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(DOCS), { status: 200, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", f);
  return f;
};

describe("site search", () => {
  it("opens from the top bar's Search button, and with / and Ctrl+K", async () => {
    mockFetch();
    render(<SearchButton />);
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByRole("dialog", { name: "Search" })).toBeTruthy();
    fireEvent.keyDown(box(), { key: "Escape" });
    expect(dialog()).toBeNull();
    fireEvent.keyDown(document.body, { key: "/" });
    expect(await screen.findByRole("dialog", { name: "Search" })).toBeTruthy();
    fireEvent.keyDown(box(), { key: "Escape" });
    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true });
    expect(await screen.findByRole("dialog", { name: "Search" })).toBeTruthy();
    fireEvent.keyDown(box(), { key: "Escape" });
    fireEvent.keyDown(document.body, { key: "k", metaKey: true });
    expect(await screen.findByRole("dialog", { name: "Search" })).toBeTruthy();
  });

  it("doesn't open on / in a text field, a textarea or an editable area, nor on Ctrl+K in an editor", async () => {
    mockFetch();
    render(
      <>
        <input aria-label="field" />
        <textarea aria-label="editor" />
        <div contentEditable aria-label="editable" suppressContentEditableWarning>
          x
        </div>
        <div role="textbox" tabIndex={0} aria-label="terminal" />
        <SearchButton />
      </>,
    );
    for (const name of ["field", "editor", "terminal"]) fireEvent.keyDown(screen.getByLabelText(name), { key: "/" });
    fireEvent.keyDown(screen.getByText("x"), { key: "/" });
    fireEvent.keyDown(screen.getByLabelText("editor"), { key: "k", ctrlKey: true });
    fireEvent.keyDown(screen.getByText("x"), { key: "k", ctrlKey: true });
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(dialog()).toBeNull();
  });

  it("opens with / from a slider, a checkbox or a radio button, but not from a text-like field", async () => {
    mockFetch();
    render(
      <>
        <input type="range" aria-label="slider" />
        <input type="checkbox" aria-label="tick" />
        <input type="radio" aria-label="pick" />
        <input type="email" aria-label="email" />
        <input type="search" aria-label="find" />
        <input type="number" aria-label="count" />
        <SearchButton />
      </>,
    );
    for (const name of ["email", "find", "count"]) fireEvent.keyDown(screen.getByLabelText(name), { key: "/" });
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(dialog()).toBeNull();
    for (const name of ["slider", "tick", "pick"]) {
      fireEvent.keyDown(screen.getByLabelText(name), { key: "/" });
      expect(await screen.findByRole("dialog", { name: "Search" }), name).toBeTruthy();
      fireEvent.keyDown(box(), { key: "Escape" });
    }
  });

  it("ignores a key event with no key, as autofill sends", async () => {
    mockFetch();
    render(<SearchButton />);
    const errors: unknown[] = [];
    const onError = (e: ErrorEvent) => errors.push(e.error);
    window.addEventListener("error", onError);
    // Autofill's keydown has no key at all.
    const e = new KeyboardEvent("keydown", { bubbles: true, ctrlKey: true });
    Object.defineProperty(e, "key", { value: undefined });
    document.body.dispatchEvent(e);
    window.removeEventListener("error", onError);
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(errors).toEqual([]);
    expect(dialog()).toBeNull();
  });

  it("on a Mac, leaves Ctrl+K to a text field and opens with ⌘K there", async () => {
    mockFetch();
    vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
    render(
      <>
        <input aria-label="field" />
        <SearchButton />
      </>,
    );
    fireEvent.keyDown(screen.getByLabelText("field"), { key: "k", ctrlKey: true });
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(dialog()).toBeNull();
    fireEvent.keyDown(screen.getByLabelText("field"), { key: "k", metaKey: true });
    expect(await screen.findByRole("dialog", { name: "Search" })).toBeTruthy();
    fireEvent.keyDown(box(), { key: "Escape" });
    // Outside a text field, Ctrl+K still opens search on a Mac.
    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true });
    expect(await screen.findByRole("dialog", { name: "Search" })).toBeTruthy();
  });

  it("shows examples when empty, and fills the box with one when chosen", async () => {
    render(<SearchDialog onClose={() => {}} loadIndex={ready} />);
    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    const examples = within(screen.getByRole("group", { name: "Try" })).getAllByRole("button").map((b) => b.textContent);
    expect(examples).toEqual(["p99", "LEFT JOIN", "Kafka", "binary search", "chmod"]);
    fireEvent.click(screen.getByRole("button", { name: "Kafka" }));
    expect(box().value).toBe("Kafka");
    expect(document.activeElement).toBe(box());
  });

  it("lists results as you type, moves with the arrows and opens one with Enter", async () => {
    const onClose = vi.fn();
    render(<SearchDialog onClose={onClose} loadIndex={ready} />);
    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    expect(document.activeElement).toBe(box());
    type("cach");
    expect(options().map((o) => o.querySelector(".search-name")!.textContent)).toEqual(["Caching — Survive the flash sale", "CDN"]);
    expect(options()[0]!.getAttribute("aria-selected")).toBe("true");
    expect(box().getAttribute("aria-activedescendant")).toBe(options()[0]!.id);
    expect(options()[0]!.querySelector(".search-where")!.textContent).toBe("Lesson · System Design › Speed");
    expect(options()[1]!.querySelector("mark")!.textContent).toBe("caching");
    fireEvent.keyDown(box(), { key: "ArrowDown" });
    expect(options()[1]!.getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(box(), { key: "ArrowDown" });
    expect(options()[0]!.getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(box(), { key: "ArrowUp" });
    fireEvent.keyDown(box(), { key: "Enter" });
    expect(push).toHaveBeenCalledWith("/system-design/cdn");
    expect(onClose).toHaveBeenCalledWith("open");
    expect(options()[0]!.getAttribute("href")).toBe("/system-design/caching");
  });

  it("leaves the window open when a result is opened in a new tab or window", async () => {
    const onClose = vi.fn();
    render(<SearchDialog onClose={onClose} loadIndex={ready} />);
    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    type("cach");
    for (const mod of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }]) fireEvent.click(options()[1]!, mod);
    expect(onClose).not.toHaveBeenCalled();
    expect(dialog()).toBeTruthy();
    fireEvent.click(options()[1]!);
    expect(onClose).toHaveBeenCalledWith("open");
  });

  it("keeps the keyboard in the box after a result is opened in a new tab, even though the click focused the link", async () => {
    render(<SearchDialog onClose={() => {}} loadIndex={ready} />);
    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    type("cach");
    // A browser moves focus to a link as it's pressed; a modified or middle click then leaves the page as it is.
    options()[1]!.focus();
    fireEvent.click(options()[1]!, { ctrlKey: true });
    expect(document.activeElement).toBe(box());
    options()[1]!.focus();
    fireEvent(options()[1]!, new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 1 }));
    expect(document.activeElement).toBe(box());
  });

  it("goes to a place on this page even when the address already ends in it", async () => {
    nav.pathname = "/system-design/caching";
    window.history.replaceState(null, "", "/system-design/caching#hit-rate");
    const onClose = vi.fn();
    const docs: SearchDoc[] = [{ id: "component:cache", kind: "component", name: "Cache", where: "Components", href: "/system-design/caching#hit-rate", summary: "Keeps hot data close." }];
    render(<SearchDialog onClose={onClose} loadIndex={() => Promise.resolve(prepareIndex(docs))} />);
    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    const place = document.createElement("section");
    place.id = "hit-rate";
    place.scrollIntoView = vi.fn();
    document.body.append(place);
    type("cache");
    fireEvent.keyDown(box(), { key: "Enter" });
    // The address wouldn't change, so the router wouldn't move: the page scrolls to the place.
    expect(place.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledWith("open");
    expect(fireEvent.click(options()[0]!)).toBe(false);
    expect(place.scrollIntoView).toHaveBeenCalledTimes(2);
    expect(push).not.toHaveBeenCalled();
    // Another place on the page goes through the router as usual.
    window.history.replaceState(null, "", "/system-design/caching#edges");
    fireEvent.keyDown(box(), { key: "Enter" });
    expect(push).toHaveBeenCalledWith("/system-design/caching#hit-rate");
    place.remove();
    window.history.replaceState(null, "", "/");
  });

  it("lets Escape cancel an input method's word without closing the window", async () => {
    const onClose = vi.fn();
    render(<SearchDialog onClose={onClose} loadIndex={ready} />);
    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    type("cach");
    fireEvent.keyDown(box(), { key: "Escape", isComposing: true });
    fireEvent.keyDown(box(), { key: "Escape", keyCode: 229 });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(box(), { key: "Escape" });
    expect(onClose).toHaveBeenCalledWith("dismiss");
  });

  it("closes as if dismissed when a result is the page you're on, so focus goes back to the Search button", async () => {
    nav.pathname = "/system-design/caching";
    const onClose = vi.fn();
    render(<SearchDialog onClose={onClose} loadIndex={ready} />);
    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    type("cach");
    fireEvent.keyDown(box(), { key: "Enter" });
    expect(onClose).toHaveBeenCalledWith("dismiss");
    expect(push).not.toHaveBeenCalled();
    onClose.mockReset();
    expect(fireEvent.click(options()[0]!)).toBe(false);
    expect(onClose).toHaveBeenCalledWith("dismiss");
    // Another page still opens as usual.
    fireEvent.click(options()[1]!);
    expect(onClose).toHaveBeenLastCalledWith("open");
  });

  it("doesn't open a result on Enter while an input method is composing", async () => {
    const onClose = vi.fn();
    render(<SearchDialog onClose={onClose} loadIndex={ready} />);
    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    type("cach");
    fireEvent.keyDown(box(), { key: "Enter", isComposing: true });
    fireEvent.keyDown(box(), { key: "Enter", keyCode: 229 });
    expect(push).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("doesn't prefetch result pages while you type", async () => {
    render(<SearchDialog onClose={() => {}} loadIndex={ready} />);
    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    type("cach");
    expect(linkProps.length).toBeGreaterThan(0);
    for (const p of linkProps) expect(p.prefetch).toBe(false);
  });

  it("cuts a very long query in what's announced", async () => {
    render(<SearchDialog onClose={() => {}} loadIndex={ready} />);
    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    type("z".repeat(300));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(`No results for “${"z".repeat(60)}…”`));
  });

  it("pads the page by the scrollbar's width while open, and puts the padding back on close", async () => {
    const root = document.documentElement;
    vi.spyOn(root, "clientWidth", "get").mockReturnValue(985);
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1000);
    document.body.style.paddingRight = "4px";
    const { unmount } = render(<SearchDialog onClose={() => {}} loadIndex={ready} />);
    expect(document.body.style.overflow).toBe("hidden");
    expect(document.body.style.paddingRight).toBe("19px");
    unmount();
    expect(document.body.style.paddingRight).toBe("4px");
    document.body.style.paddingRight = "";
  });

  it("makes each result one link that is itself the option", async () => {
    render(<SearchDialog onClose={() => {}} loadIndex={ready} />);
    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    type("cach");
    const opts = options();
    expect(opts.length).toBe(2);
    for (const o of opts) {
      expect(o.tagName).toBe("A");
      expect(o.getAttribute("href")).toMatch(/^\//);
      expect(o.querySelector("a, button, input")).toBeNull();
      expect(o.parentElement!.getAttribute("role")).toBe("none");
    }
    expect(opts[0]!.getAttribute("aria-selected")).toBe("true");
    expect(box().getAttribute("aria-activedescendant")).toBe(opts[0]!.id);
  });

  it("announces how many results, and says when there are none", async () => {
    render(<SearchDialog onClose={() => {}} loadIndex={ready} />);
    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    type("cach");
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("2 results"));
    type("practice");
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("1 result"));
    type("zzzz");
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("No results for “zzzz”"));
    expect(screen.getByText("No results for “zzzz”", { selector: ".search-note" })).toBeTruthy();
  });

  it("opens over the whole page, not inside the top bar", async () => {
    mockFetch();
    render(
      <header>
        <SearchButton />
      </header>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    const d = await screen.findByRole("dialog", { name: "Search" });
    expect(d.closest("header")).toBeNull();
    expect(d.parentElement!.parentElement).toBe(document.body);
  });

  it("closes on Esc and puts focus back on the Search button", async () => {
    mockFetch();
    render(<SearchButton />);
    const button = screen.getByRole("button", { name: "Search" });
    fireEvent.click(button);
    await screen.findByRole("dialog", { name: "Search" });
    fireEvent.keyDown(box(), { key: "Escape" });
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("closes on Esc from any button in the window, not only the box", async () => {
    const onClose = vi.fn();
    render(<SearchDialog onClose={onClose} loadIndex={ready} />);
    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    for (const name of ["Close", "Kafka"]) {
      const b = screen.getByRole("button", { name });
      b.focus();
      fireEvent.keyDown(b, { key: "Escape" });
    }
    expect(onClose.mock.calls).toEqual([["dismiss"], ["dismiss"]]);
  });

  it("keeps keys pressed in the window from reaching the page behind it", async () => {
    const page = vi.fn();
    window.addEventListener("keydown", page);
    try {
      render(<SearchDialog onClose={() => {}} loadIndex={ready} />);
      await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
      fireEvent.keyDown(screen.getByRole("button", { name: "Close" }), { key: "ArrowRight" });
      fireEvent.keyDown(screen.getByRole("button", { name: "Kafka" }), { key: "r" });
      fireEvent.keyDown(box(), { key: "ArrowLeft" });
      expect(page).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("keydown", page);
    }
  });

  it("keeps Tab inside the window", async () => {
    render(<SearchDialog onClose={() => {}} loadIndex={ready} />);
    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    type("cach");
    const close = screen.getByRole("button", { name: "Close" });
    close.focus();
    fireEvent.keyDown(close, { key: "Tab" });
    expect(document.activeElement).toBe(box());
    fireEvent.keyDown(box(), { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(close);
  });

  it("loads the index once, however often it opens", async () => {
    const f = mockFetch();
    render(<SearchButton />);
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole("button", { name: "Search" }));
      await screen.findByRole("dialog", { name: "Search" });
      await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
      fireEvent.keyDown(box(), { key: "Escape" });
    }
    expect(f).toHaveBeenCalledTimes(1);
    expect(f.mock.calls[0]![0]).toBe("/search-index.json");
  });

  it("gives up on an index that hasn't arrived in 15 seconds, and fetches again next time", async () => {
    vi.useFakeTimers();
    try {
      const f = vi.fn(() => new Promise<Response>(() => {}));
      vi.stubGlobal("fetch", f);
      const first = fetchDocs();
      const settled = vi.fn();
      first.catch(settled);
      await vi.advanceTimersByTimeAsync(14_900);
      expect(settled).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(200);
      expect(settled).toHaveBeenCalled();
      void fetchDocs().catch(() => {});
      expect(f).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("says when the index can't load, and tries again", async () => {
    let calls = 0;
    const flaky = () => (++calls === 1 ? Promise.reject(new Error("offline")) : ready());
    render(<SearchDialog onClose={() => {}} loadIndex={flaky} />);
    expect(await screen.findByText("Search couldn't load. Check your connection and try again.", { selector: ".search-note" })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Search couldn't load. Check your connection and try again."));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(document.activeElement).toBe(box());
    await waitFor(() => expect(screen.queryByText(/couldn't load/)).toBeNull());
    type("cach");
    expect(options().length).toBe(2);
  });
});
