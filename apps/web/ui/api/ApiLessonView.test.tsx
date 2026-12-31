// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { direct } from "@tintelix/api";
import { vi } from "vitest";
import { ApiLessonView } from "./ApiLessonView";
import type { Sandbox } from "./sandbox";
import { getApiLesson } from "@tintelix/content";

// CodeMirror needs a real browser; a textarea stands in.
vi.mock("../sql/QueryEditor", () => ({
  QueryEditor: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <textarea aria-label="HTTP request" value={value} onChange={(e) => onChange(e.target.value)} />,
}));

const sandbox = (live = true) => async (): Promise<Sandbox> => ({ send: direct, live, dispose: vi.fn() });
const editor = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "HTTP request" });
const feedback = () => document.querySelector<HTMLElement>(".fb")!;
const send = () => fireEvent.click(screen.getByRole("button", { name: "Send" }));

describe("ApiLessonView", () => {
  it("shows the walkthrough, then task 1 with its starter", async () => {
    render(<ApiLessonView lesson={getApiLesson("what-is-an-api")!} open={sandbox()} />);
    expect(screen.getByRole("heading", { name: "Walkthrough" })).toBeTruthy();
    expect(screen.getByText("Task 1 of 4")).toBeTruthy();
    await waitFor(() => expect(editor().value).toBe("GET /v1/products/1"));
  });

  it("turns away the starter with a diff, and solves the task with the solution", async () => {
    render(<ApiLessonView lesson={getApiLesson("what-is-an-api")!} open={sandbox()} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Send" }).hasAttribute("disabled")).toBe(false));
    send();
    await waitFor(() => expect(feedback().querySelector("h3")!.textContent).toBe("Check the body"));
    expect(feedback().querySelector(".fb-diff")!.textContent).toContain('"id": 5,');
    expect(within(document.querySelector<HTMLElement>(".api-result")!).getByText("200 OK")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show solution" }));
    fireEvent.click(screen.getByRole("button", { name: "Put it in the editor" }));
    expect(editor().value).toBe("GET /v1/products/5");
    send();
    await waitFor(() => expect(feedback().textContent).toContain("Task solved"));
    expect(screen.getByText("1 of 4 solved")).toBeTruthy();
  });

  it("names a request that doesn't parse", async () => {
    render(<ApiLessonView lesson={getApiLesson("what-is-an-api")!} open={sandbox()} />);
    await waitFor(() => expect(editor().value).toBe("GET /v1/products/1"));
    fireEvent.change(editor(), { target: { value: "get /v1/products/5" } });
    send();
    await waitFor(() => expect(feedback().querySelector("h3")!.textContent).toBe("Not a request yet"));
    expect(feedback().textContent).toContain("Line 1: Methods are written in capitals");
  });

  it("re-enables Send and says so when a check throws", async () => {
    const broken = async (): Promise<Sandbox> => ({ send: async () => Promise.reject(new Error("boom")), live: true, dispose: vi.fn() });
    render(<ApiLessonView lesson={getApiLesson("what-is-an-api")!} open={broken} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Send" }).hasAttribute("disabled")).toBe(false));
    send();
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Something went wrong checking that request. Try again."));
    expect(screen.getByRole("button", { name: "Send" }).hasAttribute("disabled")).toBe(false);
  });

  it("says when requests are answered inside the page", async () => {
    render(<ApiLessonView lesson={getApiLesson("what-is-an-api")!} open={sandbox(false)} />);
    await waitFor(() => expect(screen.getByText(/won't show in the Network tab/)).toBeTruthy());
  });

  it("lists the shop's endpoints beside the tasks", () => {
    render(<ApiLessonView lesson={getApiLesson("what-is-an-api")!} open={sandbox()} />);
    expect(screen.getAllByText("/v1/customers/{id}/orders", { exact: false }).length).toBeGreaterThan(0);
  });
});
