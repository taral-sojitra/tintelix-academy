// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { getSqlLesson } from "@tintelix/content";
import type { Replay } from "@tintelix/sql";
import { vi } from "vitest";
import type { SqlClient } from "./client";
import { SqlLessonView } from "./SqlLessonView";

/** A store whose saved progress arrives only when the test lets it. */
let release: (done: string[]) => void = () => undefined;
const { getProgress } = vi.hoisted(() => ({ getProgress: vi.fn(async () => null) }));
vi.mock("../store", () => ({
  getStore: () => ({
    getPref: () => new Promise<string[]>((resolve) => (release = resolve)),
    setPref: async () => undefined,
    saveStep: async () => undefined,
    saveWalkStep: async () => undefined,
    getProgress,
  }),
}));
// CodeMirror needs a real browser; a textarea stands in.
vi.mock("./QueryEditor", () => ({
  QueryEditor: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <textarea aria-label="SQL query" value={value} onChange={(e) => onChange(e.target.value)} />,
}));

const make = () =>
  ({
    replay: vi.fn(async (sql: string): Promise<Replay> => ({ supported: false, reason: `replayed: ${sql}` })),
    check: vi.fn(),
    run: vi.fn(),
    step: vi.fn(async () => ({ outcome: null, replay: null })),
    dispose: vi.fn(),
  }) as unknown as SqlClient;

const lesson = getSqlLesson("select")!;
const of = `of ${lesson.tasks.length}`;
/** Lets the page's load run on to reading its record, which it does just after setting the saved place. */
async function landed() {
  for (let i = 0; i < 50 && !getProgress.mock.calls.length; i++) await Promise.resolve();
  expect(getProgress).toHaveBeenCalled();
}

describe("SqlLessonView and saved progress", () => {
  beforeEach(() => getProgress.mockClear());

  it("opens on the first unsolved task when the learner hasn't acted", async () => {
    render(<SqlLessonView lesson={getSqlLesson("select")!} makeClient={make} />);
    // Task 1 was solved on an earlier visit.
    release([lesson.tasks[0]!.id]);
    await waitFor(() => expect(screen.getByText(`Task 2 ${of}`)).toBeTruthy());
  });

  it("stays on the task the learner is typing in when saved progress lands after they start", async () => {
    render(<SqlLessonView lesson={getSqlLesson("select")!} makeClient={make} />);
    const box = screen.getByRole("textbox", { name: "SQL query" }) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "SELECT name FROM products" } });
    release([lesson.tasks[0]!.id]);
    await landed();
    await waitFor(() => expect(screen.getByText(`1 ${of} solved`)).toBeTruthy());
    expect(screen.getByText(`Task 1 ${of}`)).toBeTruthy();
    expect(box.value).toBe("SELECT name FROM products");
  });

  it("stays on the task the learner picked when saved progress lands after", async () => {
    render(<SqlLessonView lesson={getSqlLesson("select")!} makeClient={make} />);
    const tasks = screen.getByRole("region", { name: /Tasks/ });
    fireEvent.click(tasks.querySelectorAll("li button")[2]!);
    expect(screen.getByText(`Task 3 ${of}`)).toBeTruthy();
    release([lesson.tasks[0]!.id]);
    await landed();
    await waitFor(() => expect(screen.getByText(`1 ${of} solved`)).toBeTruthy());
    expect(screen.getByText(`Task 3 ${of}`)).toBeTruthy();
  });

  describe("a ?task= link", () => {
    afterEach(() => window.history.replaceState(null, "", "/"));

    it("opens the task it names, even when saved progress would pick another", async () => {
      window.history.replaceState(null, "", `/sql/select?task=${lesson.tasks[2]!.id}`);
      render(<SqlLessonView lesson={getSqlLesson("select")!} makeClient={make} />);
      release([lesson.tasks[0]!.id]);
      await landed();
      await waitFor(() => expect(screen.getByText(`1 ${of} solved`)).toBeTruthy());
      expect(screen.getByText(`Task 3 ${of}`)).toBeTruthy();
    });

    it("drops ?task= from the address once it has opened its task", async () => {
      window.history.replaceState(null, "", `/sql/select?task=${lesson.tasks[2]!.id}#x`);
      render(<SqlLessonView lesson={getSqlLesson("select")!} makeClient={make} />);
      await waitFor(() => expect(window.location.search).toBe(""));
      expect(window.location.pathname + window.location.hash).toBe("/sql/select#x");
    });

    it("ignores a ?task= that names no task", async () => {
      window.history.replaceState(null, "", "/sql/select?task=nope");
      render(<SqlLessonView lesson={getSqlLesson("select")!} makeClient={make} />);
      release([lesson.tasks[0]!.id]);
      await waitFor(() => expect(screen.getByText(`Task 2 ${of}`)).toBeTruthy());
    });
  });
});
