// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: vi.fn() }) }));

// The first two downloads of the window's code fail (offline, or a tab opened before a deploy); the third works.
const state = vi.hoisted(() => ({ downloads: 0 }));
vi.mock("./SearchDialog", async (importOriginal) => {
  state.downloads++;
  if (state.downloads <= 2) throw new Error("Failed to fetch dynamically imported module");
  return importOriginal();
});

afterEach(cleanup);

describe("the Search button when the window's code can't download", () => {
  it("keeps the page, says search couldn't load, closes with Esc, and tries again", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { status: 200 })));
    const { SearchButton } = await import("./SearchButton");
    render(
      <main>
        <h1>The lesson you were on</h1>
        <SearchButton />
      </main>,
    );
    const button = screen.getByRole("button", { name: "Search" });

    fireEvent.click(button);
    let retry = await screen.findByRole("button", { name: "Try again" });
    expect(screen.getByRole("alert").textContent).toBe("Search couldn't load. Check your connection and try again.");
    expect(screen.getByRole("heading", { name: "The lesson you were on" })).toBeTruthy();
    // The message takes focus in an effect, which can run just after the button first appears.
    await waitFor(() => expect(document.activeElement).toBe(retry));
    fireEvent.keyDown(retry, { key: "Tab" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(button);

    fireEvent.click(button);
    retry = await screen.findByRole("button", { name: "Try again" });
    fireEvent.click(retry);
    expect(await screen.findByRole("combobox", { name: "Search lessons, cheatsheets and challenges" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(state.downloads).toBe(3);
  });
});
