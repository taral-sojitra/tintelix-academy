// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { direct } from "@tintelix/api";
import { vi } from "vitest";
import { ApiLessonView } from "./ApiLessonView";
import type { Sandbox } from "./sandbox";
import { getApiLesson } from "@tintelix/content";

/** A store whose saved progress arrives only when the test lets it. */
let release: (done: string[]) => void = () => undefined;
const { saveWalkStep, getProgress } = vi.hoisted(() => ({ saveWalkStep: vi.fn(async () => undefined), getProgress: vi.fn(async () => null) }));
vi.mock("../store", () => ({
  getStore: () => ({
    getPref: () => new Promise<string[]>((resolve) => (release = resolve)),
    setPref: async () => undefined,
    saveStep: async () => undefined,
    saveWalkStep,
    getProgress,
  }),
}));
vi.mock("../sql/QueryEditor", () => ({
  QueryEditor: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <textarea aria-label="HTTP request" value={value} onChange={(e) => onChange(e.target.value)} />,
}));

const open = async (): Promise<Sandbox> => ({ send: direct, live: true, dispose: vi.fn() });

describe("ApiLessonView and saved progress", () => {
  it("saves the walkthrough step it opens on, so Practice can offer that step's questions", async () => {
    render(<ApiLessonView lesson={getApiLesson("what-is-an-api")!} open={open} />);
    await waitFor(() => expect(saveWalkStep).toHaveBeenCalledWith("api-what-is-an-api", 0));
  });

  it("keeps a task solved before the saved progress arrived", async () => {
    render(<ApiLessonView lesson={getApiLesson("what-is-an-api")!} open={open} />);
    const send = screen.getByRole("button", { name: "Send" });
    await waitFor(() => expect(send.hasAttribute("disabled")).toBe(false));
    fireEvent.change(screen.getByRole("textbox", { name: "HTTP request" }), { target: { value: "GET /v1/products/5" } });
    fireEvent.click(send);
    await waitFor(() => expect(screen.getByText("1 of 4 solved")).toBeTruthy());
    release(["customer-two"]);
    await waitFor(() => expect(screen.getByText("2 of 4 solved")).toBeTruthy());
    expect(screen.getByText("Task 1 of 4")).toBeTruthy();
  });

  it("stays on the task the learner sent from when saved progress lands just before the click is drawn", async () => {
    const broken = async (): Promise<Sandbox> => ({ send: async () => Promise.reject(new Error("boom")), live: true, dispose: vi.fn() });
    render(<ApiLessonView lesson={getApiLesson("what-is-an-api")!} open={broken} />);
    const send = screen.getByRole("button", { name: "Send" });
    await waitFor(() => expect(send.hasAttribute("disabled")).toBe(false));
    // Task 1 was solved on an earlier visit: the saved place, task 2, is set, but not yet drawn, when Send is clicked.
    getProgress.mockClear();
    release(["product-five"]);
    // The page reads its record just after setting the saved place, so once it has, the place is set but not drawn.
    for (let i = 0; i < 50 && !getProgress.mock.calls.length; i++) await Promise.resolve();
    expect(getProgress).toHaveBeenCalled();
    fireEvent.click(send);
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Something went wrong checking that request. Try again."));
    expect(screen.getByText("Task 1 of 4")).toBeTruthy();
  });
  it("opens on the first unsolved task when the learner hasn't acted", async () => {
    render(<ApiLessonView lesson={getApiLesson("what-is-an-api")!} open={open} />);
    // Task 1 was solved on an earlier visit.
    release(["product-five"]);
    await waitFor(() => expect(screen.getByText("Task 2 of 4")).toBeTruthy());
  });

  it("stays on the task the learner is typing in when saved progress lands after they start", async () => {
    render(<ApiLessonView lesson={getApiLesson("what-is-an-api")!} open={open} />);
    const box = screen.getByRole("textbox", { name: "HTTP request" }) as HTMLTextAreaElement;
    await waitFor(() => expect(box.value).toBe("GET /v1/products/1"));
    fireEvent.change(box, { target: { value: "GET /v1/products/5" } });
    // Task 1 was solved on an earlier visit: the saved place, task 2, arrives after the learner has started typing.
    getProgress.mockClear();
    release(["product-five"]);
    for (let i = 0; i < 50 && !getProgress.mock.calls.length; i++) await Promise.resolve();
    expect(getProgress).toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText("1 of 4 solved")).toBeTruthy());
    expect(screen.getByText("Task 1 of 4")).toBeTruthy();
    expect(box.value).toBe("GET /v1/products/5");
  });

  describe("a ?task= link", () => {
    afterEach(() => window.history.replaceState(null, "", "/"));

    it("opens the task it names, even when saved progress would pick another", async () => {
      window.history.replaceState(null, "", "/apis/what-is-an-api?task=diyas-orders");
      render(<ApiLessonView lesson={getApiLesson("what-is-an-api")!} open={open} />);
      getProgress.mockClear();
      release(["product-five"]);
      for (let i = 0; i < 50 && !getProgress.mock.calls.length; i++) await Promise.resolve();
      await waitFor(() => expect(screen.getByText("1 of 4 solved")).toBeTruthy());
      expect(screen.getByText("Task 3 of 4")).toBeTruthy();
    });

    it("drops ?task= from the address once it has opened its task", async () => {
      window.history.replaceState(null, "", "/apis/what-is-an-api?task=diyas-orders#x");
      render(<ApiLessonView lesson={getApiLesson("what-is-an-api")!} open={open} />);
      await waitFor(() => expect(window.location.search).toBe(""));
      expect(window.location.pathname + window.location.hash).toBe("/apis/what-is-an-api#x");
    });

    it("ignores a ?task= that names no task", async () => {
      window.history.replaceState(null, "", "/apis/what-is-an-api?task=nope");
      render(<ApiLessonView lesson={getApiLesson("what-is-an-api")!} open={open} />);
      release(["product-five"]);
      await waitFor(() => expect(screen.getByText("Task 2 of 4")).toBeTruthy());
    });
  });
});
