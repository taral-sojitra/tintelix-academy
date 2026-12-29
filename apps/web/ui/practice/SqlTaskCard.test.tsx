// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { sqlLessons } from "@tintelix/content";
import type { Checked } from "@tintelix/sql";
import { vi } from "vitest";
import type { SqlClient } from "../sql/client";
import { toSessionCard, type SqlTaskContent } from "./data";
import { makeEngines } from "./engines";
import { SqlTaskCard } from "./SqlTaskCard";

// CodeMirror needs a real browser; a textarea stands in.
vi.mock("../sql/QueryEditor", () => ({
  QueryEditor: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <textarea aria-label="SQL query" value={value} onChange={(e) => onChange(e.target.value)} />,
}));

import { useEffect } from "react";
const useEffectOnUnmount = (f: () => void) => useEffect(() => f, []);

const select = sqlLessons.find((l) => l.slug === "select")!;
const task = select.tasks[0]!;
const content = (lesson = select, i = 0): SqlTaskContent => {
  const c = toSessionCard(`task:${lesson.id}/${lesson.tasks[i]!.id}`)!.content;
  if (c.kind !== "task" || c.task.subject !== "sql") throw new Error("not a SQL task card");
  return c.task;
};
const passed: Checked = { run: { ok: true, result: { columns: ["name"], rows: [["Earbuds"]] }, command: "SELECT", rowCount: 1, ms: 1 }, feedback: { ok: true } };
const wrong: Checked = { run: { ok: true, result: { columns: ["n"], rows: [[1]] }, command: "SELECT", rowCount: 1, ms: 1 }, feedback: { ok: false, kind: "columns", message: "Pick the name and price columns." } as Checked["feedback"] };

/** A client whose start-up finishes only when the test says so, and whose checks answer what the test queues. */
function fakeClient() {
  let boot!: (ok: boolean) => void;
  const booting = new Promise<boolean>((resolve) => (boot = resolve));
  const answers: Checked[] = [];
  const client = {
    ready: vi.fn(() => booting),
    check: vi.fn(async () => answers.shift() ?? passed),
    setSetup: vi.fn(),
    setTransactions: vi.fn(),
    dispose: vi.fn(),
  };
  return { client, boot, answers, make: () => client as unknown as SqlClient };
}

function renderCard(f = fakeClient(), c = content()) {
  const onResult = vi.fn();
  const engines = makeEngines(f.make);
  const view = render(<SqlTaskCard content={c} engines={engines} result={null} onResult={onResult} />);
  return { f, onResult, engines, view, c };
}

describe("a SQL task card", () => {
  it("shows the task with its starter and a loading line until the database is ready", async () => {
    const { f } = renderCard();
    expect(screen.getByText(select.title, { exact: false })).toBeTruthy();
    expect((screen.getByRole("textbox", { name: "SQL query" }) as HTMLTextAreaElement).value).toBe(task.starter);
    expect(screen.getByRole("status").textContent).toBe("Starting Postgres in your browser…");
    await act(async () => f.boot(true));
    expect(screen.getByRole("status").textContent).toBe("Postgres is ready · runs in your browser");
  });

  it("shows the lesson's feedback on a wrong run without marking the card", async () => {
    const { f, onResult } = renderCard();
    f.answers.push(wrong);
    await act(async () => f.boot(true));
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(await screen.findByText("Pick the name and price columns.")).toBeTruthy();
    expect(onResult).not.toHaveBeenCalled();
    expect(f.client.check).toHaveBeenCalledWith(task, task.starter);
  });

  it("marks the card right when a run passes, with the query run as the answer", async () => {
    const { f, onResult } = renderCard();
    await act(async () => f.boot(true));
    fireEvent.change(screen.getByRole("textbox", { name: "SQL query" }), { target: { value: task.solution } });
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(true, task.solution));
  });

  it("shows the solution and its verdict once marked", async () => {
    const f = fakeClient();
    render(<SqlTaskCard content={content()} engines={makeEngines(f.make)} result={{ correct: true, answer: task.solution }} onResult={() => {}} />);
    expect(screen.getByText("Solved.", { exact: false })).toBeTruthy();
    expect(screen.getByText("The lesson's solution")).toBeTruthy();
    expect(document.querySelector(".px-verdict code")?.textContent).toBe(task.solution);
  });

  it("asks before Show the solution puts the solution in and marks the card wrong", async () => {
    const { onResult } = renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Show the solution" }));
    expect(onResult).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Keep trying" }));
    expect(onResult).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Show the solution" }));
    fireEvent.click(screen.getByRole("button", { name: "Show it" }));
    expect((screen.getByRole("textbox", { name: "SQL query" }) as HTMLTextAreaElement).value).toBe(task.solution);
    expect(onResult).toHaveBeenCalledWith(false, task.solution);
  });

  it("shows Running… while a retried run is under way after a failed start", async () => {
    const { f } = renderCard();
    let finish!: (c: Checked) => void;
    f.client.check.mockImplementationOnce(() => new Promise<Checked>((r) => (finish = r)));
    await act(async () => f.boot(false));
    expect(screen.getByRole("status").textContent).toBe("The practice database couldn't start. Try again, and if it still won't, reload the page.");
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(screen.getByRole("status").textContent).toBe("Running…");
    await act(async () => finish(passed));
  });

  it("says a run pressed while Postgres starts will run when it's ready", async () => {
    const { f } = renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(screen.getByRole("status").textContent).toBe("Starting Postgres in your browser… your query will run when it's ready.");
    await act(async () => f.boot(true));
  });

  it("shows the hint without marking", async () => {
    const { onResult } = renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Show hint" }));
    expect(screen.getByText(task.hint.replace(/\*\*|`/g, "").slice(0, 20), { exact: false })).toBeTruthy();
    expect(onResult).not.toHaveBeenCalled();
  });

  it("says the database couldn't start, and leaves the card unmarked", async () => {
    const { f, onResult } = renderCard();
    const message = "The practice database couldn't start. Try again, and if it still won't, reload the page.";
    f.answers.push({ run: { ok: false, message }, feedback: { ok: false, kind: "error", message } } as Checked);
    await act(async () => f.boot(false));
    expect(screen.getByRole("status").textContent).toBe(message);
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    expect((await screen.findAllByText(message)).length).toBeGreaterThan(0);
    expect(onResult).not.toHaveBeenCalled();
  });

  it("builds the card's client with its lesson's setup and transactions, once per lesson", async () => {
    const paged = sqlLessons.find((l) => l.slug === "limit-offset")!;
    const tx = sqlLessons.find((l) => l.transactions)!;
    const f = fakeClient();
    const engines = makeEngines(f.make);
    const a = engines.sql(content(paged, 0));
    expect(engines.sql(content(paged, 1))).toBe(a);
    expect(f.client.setSetup).toHaveBeenCalledWith(paged.setup);
    engines.sql(content(tx, 0));
    expect(f.client.setTransactions).toHaveBeenCalledWith(true);
    engines.dispose();
    expect(f.client.dispose).toHaveBeenCalledTimes(2);
  });

  it("moves focus to the verdict once, then leaves it where the learner puts it", async () => {
    const f = fakeClient();
    const engines = makeEngines(f.make);
    const view = render(<SqlTaskCard content={content()} engines={engines} result={null} onResult={() => {}} />);
    view.rerender(<SqlTaskCard content={content()} engines={engines} result={{ correct: true, answer: task.solution }} onResult={() => {}} />);
    expect(document.activeElement?.classList.contains("px-verdict")).toBe(true);
    const box = screen.getByRole("textbox", { name: "SQL query" });
    box.focus();
    fireEvent.change(box, { target: { value: "SELECT 1" } });
    expect(document.activeElement).toBe(box);
  });

  it("keeps one database running: a card from another lesson stops the last one", () => {
    const made: { dispose: ReturnType<typeof vi.fn> }[] = [];
    const engines = makeEngines(() => {
      const c = { ...fakeClient().client };
      made.push(c);
      return c as unknown as SqlClient;
    });
    const paged = sqlLessons.find((l) => l.slug === "limit-offset")!;
    const a = engines.sql(content(select, 0));
    expect(engines.sql(content(select, 1))).toBe(a);
    engines.sql(content(paged, 0));
    expect(made).toHaveLength(2);
    expect(made[0]!.dispose).toHaveBeenCalledTimes(1);
    expect(made[1]!.dispose).not.toHaveBeenCalled();
    engines.dispose();
    expect(made[1]!.dispose).toHaveBeenCalledTimes(1);
  });

  it("takes the focus when it appears, as a question card does", () => {
    renderCard();
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Task card");
  });

  it("runs on a live database under StrictMode, whose extra unmount stops the first one", async () => {
    const made: { disposed: boolean }[] = [];
    const engines = makeEngines(() => {
      const c = {
        disposed: false,
        ready: vi.fn(async () => !c.disposed),
        check: vi.fn(async (): Promise<Checked> => (c.disposed ? { run: { ok: false, message: "stopped" }, feedback: { ok: false, kind: "error", message: "stopped" } } as Checked : passed)),
        setSetup: vi.fn(),
        setTransactions: vi.fn(),
        dispose: vi.fn(() => (c.disposed = true)),
      };
      made.push(c);
      return c as unknown as SqlClient;
    });
    const onResult = vi.fn();
    function Session() {
      // The session stops its engines on unmount, as ReviewSession does.
      useEffectOnUnmount(() => engines.dispose());
      return <SqlTaskCard content={content()} engines={engines} result={null} onResult={onResult} />;
    }
    render(
      <StrictMode>
        <Session />
      </StrictMode>,
    );
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Postgres is ready · runs in your browser"));
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(true, task.starter));
    expect(made.filter((c) => !c.disposed)).toHaveLength(1);
  });
});
