// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { render, screen, waitFor } from "@testing-library/react";
import type { SqlLesson, SqlStep } from "@tintelix/schema";
import { vi } from "vitest";
import type { SqlClient } from "./client";
import { SqlLessonView } from "./SqlLessonView";
import { getSqlLesson } from "@tintelix/content";

vi.mock("./QueryEditor", () => ({ QueryEditor: () => <textarea aria-label="SQL query" /> }));

const walk = [{ id: "intro", tag: "concept", title: "The app asks", body: "Body.", tables: ["products"], summary: "S." }] as SqlStep[];
vi.mock("@tintelix/content", async (actual) => {
  const content = await actual<typeof import("@tintelix/content")>();
  return {
    ...content,
    // Built once: the view's effect depends on the lesson object, as the real registry hands out the same one each time.
    getSqlLesson: (() => {
      const made = new Map<string, SqlLesson>();
      const make = (slug: string): SqlLesson | undefined => {
        const l = content.getSqlLesson(slug);
        if (slug === "select") return { ...l, walk } as SqlLesson;
        return l;
      };
      return (slug: string) => {
        if (!made.has(slug)) made.set(slug, make(slug)!);
        return made.get(slug);
      };
    })(),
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
  it("puts the walkthrough above the tasks and links past it", async () => {
    const c = client();
    const { container } = render(<SqlLessonView lesson={getSqlLesson("select")!} makeClient={() => c as unknown as SqlClient} />);
    expect(screen.getByRole("heading", { name: "Walkthrough" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Skip to tasks" }).getAttribute("href")).toBe("#tasks");
    expect(container.querySelector("#tasks")).not.toBeNull();
    expect(container.querySelector(".walk")!.compareDocumentPosition(container.querySelector("#tasks")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await waitFor(() => expect(c.step).toHaveBeenCalledWith(walk, 0));
  });
});
