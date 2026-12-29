// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { apiLessons } from "@tintelix/content";
import { vi } from "vitest";
import { ApiTaskCard, checkCard } from "./ApiTaskCard";
import { toSessionCard, type ApiTaskContent } from "./data";

// CodeMirror needs a real browser; a textarea stands in.
vi.mock("../sql/QueryEditor", () => ({
  QueryEditor: ({ value, onChange, lang }: { value: string; onChange: (v: string) => void; lang?: string }) => <textarea aria-label={lang === "http" ? "HTTP request" : "SQL query"} value={value} onChange={(e) => onChange(e.target.value)} />,
}));

const first = apiLessons.find((l) => l.slug === "what-is-an-api")!;
const t1 = first.tasks[0]!;
const content = (lesson = first, i = 0): ApiTaskContent => {
  const c = toSessionCard(`task:${lesson.id}/${lesson.tasks[i]!.id}`)!.content;
  if (c.kind !== "task" || c.task.subject !== "api") throw new Error("not an API task card");
  return c.task;
};
const editor = () => screen.getByRole("textbox", { name: "HTTP request" }) as HTMLTextAreaElement;

function renderCard(c = content()) {
  const onResult = vi.fn();
  render(<ApiTaskCard content={c} result={null} onResult={onResult} />);
  return { onResult };
}

describe("an API task card", () => {
  it("shows the task, the request editor with its starter, and Send", () => {
    renderCard();
    expect(screen.getByText(`Task · ${first.title}`)).toBeTruthy();
    expect(editor().value).toBe(t1.starter);
    expect(screen.getByRole("button", { name: "Send" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Ready to send.");
  });

  it("shows the lesson's feedback on a wrong send without marking the card", async () => {
    const { onResult } = renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("Sent. The reply isn't the one the task wants yet.")).toBeTruthy();
    expect(document.querySelector(".fb-warn, .fb-bad, .fb-err")).toBeTruthy();
    expect(onResult).not.toHaveBeenCalled();
  });

  it("says a request that doesn't parse, without marking", async () => {
    const { onResult } = renderCard();
    fireEvent.change(editor(), { target: { value: "please send the products" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("Not a request yet")).toBeTruthy();
    expect(screen.getByText("Nothing was sent: the request doesn't read as HTTP.")).toBeTruthy();
    expect(onResult).not.toHaveBeenCalled();
  });

  it("marks the card right when the request passes, and shows the reply", async () => {
    const { onResult } = renderCard();
    fireEvent.change(editor(), { target: { value: t1.solution } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(true, t1.solution));
    expect(screen.getByRole("status").textContent).toBe("The reply matches: task solved.");
    expect(document.querySelector(".px-task-reply")?.textContent).toMatch(/200/);
  });

  it("passes every API task's solution in a card, with each lesson's own shop", async () => {
    const failing: string[] = [];
    for (const l of apiLessons)
      for (let i = 0; i < l.tasks.length; i++) {
        const got = await checkCard(content(l, i), l.tasks[i]!.solution);
        if (!got.feedback.ok) failing.push(`${l.id}/${l.tasks[i]!.id}`);
      }
    expect(failing).toEqual([]);
  });

  it("shows the shop's endpoints behind a Shop API toggle", () => {
    renderCard();
    const shop = screen.getByText("Shop API").closest("details")!;
    expect(shop.open).toBe(false);
    expect(shop.querySelector("table")).toBeTruthy();
  });

  it("asks before Show the solution marks the card wrong; Keep trying marks nothing", () => {
    const { onResult } = renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Show the solution" }));
    expect(screen.getByText("This counts as not solved. Show it?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Keep trying" }));
    expect(onResult).not.toHaveBeenCalled();
    expect(editor().value).toBe(t1.starter);
    fireEvent.click(screen.getByRole("button", { name: "Show the solution" }));
    fireEvent.click(screen.getByRole("button", { name: "Show it" }));
    expect(onResult).toHaveBeenCalledWith(false, t1.solution);
    expect(editor().value).toBe(t1.solution);
  });

  it("moves focus into the confirm row, and back to Show the solution on Keep trying", () => {
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Show the solution" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep trying" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep trying" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Show the solution" }));
  });
});
