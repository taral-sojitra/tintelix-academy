// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { lessonSummaries } from "@tintelix/content";
import { LessonList } from "./LessonList";

describe("the lesson list", () => {
  it("says where progress is kept and links to back it up", () => {
    const lessons = lessonSummaries("sql");
    const { container } = render(<LessonList subject="sql" title="SQL" lessons={lessons} current={lessons[1]!.id} />);
    const note = container.querySelector(".side-note")!;
    expect(note.textContent).toBe("Progress is saved in this browser. Back it up");
    expect(screen.getByRole("link", { name: "Back it up" }).getAttribute("href")).toBe("/progress");
  });
});
