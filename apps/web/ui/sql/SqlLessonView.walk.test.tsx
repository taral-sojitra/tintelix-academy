// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { render, screen, waitFor } from "@testing-library/react";
import type { SqlLesson, SqlStep } from "@tintelix/schema";
import { vi } from "vitest";
import type { SqlClient } from "./client";
import { SqlLessonView } from "./SqlLessonView";

vi.mock("./QueryEditor", () => ({ QueryEditor: () => <textarea aria-label="SQL query" /> }));

const walk = [{ id: "intro", tag: "concept", title: "The app asks", body: "Body.", tables: ["products"], summary: "S." }] as SqlStep[];
vi.mock("@tintelix/content", async (actual) => {
  const content = await actual<typeof import("@tintelix/content")>();
  return {
    ...content,
    getSqlLesson: (slug: string) => {
      const l = content.getSqlLesson(slug);
      return slug === "select" ? ({ ...l, explain: undefined, walk } as SqlLesson) : l;
    },
  };
});

const client = () => ({
  replay: vi.fn(async () => ({ supported: false, reason: "r" })),
  check: vi.fn(),
  run: vi.fn(),
  step: vi.fn(async () => ({ outcome: null, replay: null, snapshot: [] })),
  dispose: vi.fn(),
});

describe("SqlLessonView with a walkthrough", () => {
  it("puts the walkthrough above the tasks, links past it, and drops the explain prose", async () => {
    const c = client();
    const { container } = render(<SqlLessonView slug="select" makeClient={() => c as unknown as SqlClient} />);
    expect(screen.getByRole("heading", { name: "Walkthrough" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Skip to tasks" }).getAttribute("href")).toBe("#tasks");
    expect(container.querySelector("#tasks")).not.toBeNull();
    expect(container.querySelector(".walk")!.compareDocumentPosition(container.querySelector("#tasks")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelector(".sql-explain")).toBeNull();
    await waitFor(() => expect(c.step).toHaveBeenCalledWith(walk, 0));
  });

  it("keeps the explain prose and shows no walkthrough for a lesson without one", () => {
    const { container } = render(<SqlLessonView slug="create-index" makeClient={() => client() as unknown as SqlClient} />);
    expect(container.querySelector(".walk")).toBeNull();
    expect(container.querySelector(".sql-explain")).not.toBeNull();
  });
});
