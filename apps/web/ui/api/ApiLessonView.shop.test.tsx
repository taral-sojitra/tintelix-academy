// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { direct } from "@tintelix/api";
import type { ApiLesson } from "@tintelix/schema";
import { vi } from "vitest";
import { ApiLessonView } from "./ApiLessonView";
import { ApiReference } from "./ApiReference";
import { ApiWalkthrough } from "./ApiWalkthrough";
import type { Sandbox } from "./sandbox";

vi.mock("../sql/QueryEditor", () => ({
  QueryEditor: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <textarea aria-label="HTTP request" value={value} onChange={(e) => onChange(e.target.value)} />,
}));

// A copy of lesson 1 whose shop has versioning, and whose first task and second step go to /v2.
vi.mock("@tintelix/content", async (real) => {
  const content = await real<typeof import("@tintelix/content")>();
  const base = content.getApiLesson("what-is-an-api")!;
  const versioned: ApiLesson = {
    ...base,
    id: "api-versioned",
    slug: "versioned",
    shop: { versioning: true },
    tasks: [{ id: "v2-one", prompt: "Get product 1 from v2.", hint: "Use /v2.", starter: "GET /v1/products/1", solution: "GET /v2/products/1" }, ...base.tasks.slice(1)],
    walk: base.walk.map((s, i) => (i === 1 ? { ...s, request: "GET /v2/products/1", app: null } : s)),
  };
  return { ...content, getApiLesson: (slug: string) => (slug === "versioned" ? versioned : content.getApiLesson(slug)) };
});
const { getApiLesson } = await import("@tintelix/content");

const sandbox = async (): Promise<Sandbox> => ({ send: direct, live: true, dispose: vi.fn() });
const editor = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "HTTP request" });
const feedback = () => document.querySelector<HTMLElement>(".fb")!;
const sendRequest = async (text: string) => {
  await waitFor(() => expect(screen.getByRole("button", { name: "Send" }).hasAttribute("disabled")).toBe(false));
  fireEvent.change(editor(), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
};

describe("a lesson's own shop", () => {
  it("lists /v2 only for a shop with versioning", () => {
    const { container, unmount } = render(<ApiReference options={{ versioning: true }} />);
    expect(container.textContent).toContain("GET /v2/products/{id}");
    expect(container.textContent).toContain("Gets one product, its price in paise.");
    unmount();
    expect(render(<ApiReference />).container.textContent).not.toContain("/v2/");
  });

  it("sends the walkthrough's requests to the lesson's shop", async () => {
    const { container } = render(<ApiWalkthrough lesson={getApiLesson("versioned")!} send={direct} />);
    expect(container.querySelector("[data-panel='api']")!.textContent).toContain("/v2/products/{id}");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(container.querySelector("[data-panel='response'] .api-status")!.textContent).toBe("200 OK"));
    expect(container.querySelector("[data-panel='response']")!.textContent).toContain('"currency": "INR"');
  });

  it("checks each lesson's tasks on its own shop, one lesson after the other", async () => {
    render(<ApiLessonView lesson={getApiLesson("versioned")!} open={sandbox} />);
    await sendRequest("GET /v2/products/1");
    await waitFor(() => expect(feedback().textContent).toContain("Task solved"));
    cleanup();

    render(<ApiLessonView lesson={getApiLesson("what-is-an-api")!} open={sandbox} />);
    await sendRequest("GET /v2/products/1");
    await waitFor(() => expect(feedback().textContent).toContain("There's no /v2/products/1 on the shop API."));
  });
});
