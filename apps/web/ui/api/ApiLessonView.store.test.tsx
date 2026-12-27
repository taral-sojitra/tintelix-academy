// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { direct } from "@tintelix/api";
import { vi } from "vitest";
import { ApiLessonView } from "./ApiLessonView";
import type { Sandbox } from "./sandbox";

/** A store whose saved progress arrives only when the test lets it. */
let release: (done: string[]) => void = () => undefined;
vi.mock("../store", () => ({
  getStore: () => ({
    getPref: () => new Promise<string[]>((resolve) => (release = resolve)),
    setPref: async () => undefined,
    saveStep: async () => undefined,
    saveWalkStep: async () => undefined,
    getProgress: async () => null,
  }),
}));
vi.mock("../sql/QueryEditor", () => ({
  QueryEditor: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <textarea aria-label="HTTP request" value={value} onChange={(e) => onChange(e.target.value)} />,
}));

const open = async (): Promise<Sandbox> => ({ send: direct, live: true, dispose: vi.fn() });

describe("ApiLessonView and saved progress", () => {
  it("keeps a task solved before the saved progress arrived", async () => {
    render(<ApiLessonView slug="what-is-an-api" open={open} />);
    const send = screen.getByRole("button", { name: "Send" });
    await waitFor(() => expect(send.hasAttribute("disabled")).toBe(false));
    fireEvent.change(screen.getByRole("textbox", { name: "HTTP request" }), { target: { value: "GET /v1/products/5" } });
    fireEvent.click(send);
    await waitFor(() => expect(screen.getByText("1 of 4 solved")).toBeTruthy());
    release(["customer-two"]);
    await waitFor(() => expect(screen.getByText("2 of 4 solved")).toBeTruthy());
    expect(screen.getByText("Task 1 of 4")).toBeTruthy();
  });
});
