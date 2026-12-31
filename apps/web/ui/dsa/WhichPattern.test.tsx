// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { getDsaLesson, WHICH_PATTERN } from "@tintelix/content";
import { patternEnds } from "./patternEnds";
import { WhichPattern } from "./WhichPattern";

describe("WhichPattern's answers so far", () => {
  it("gives each answer a compact Change button: an icon, with the word kept for wide screens and screen readers", () => {
    const { container } = render(<WhichPattern ends={patternEnds()} />);
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    const item = container.querySelector(".which-trail li")!;
    const change = item.querySelector("button")!;
    expect(change.classList.contains("which-change")).toBe(true);
    expect(change.querySelector("svg")).not.toBeNull();
    expect(change.querySelector(".lbl")!.textContent).toBe("Change");
    fireEvent.click(change);
    expect(container.querySelector(".which-trail")).toBeNull();
  });
});

describe("WhichPattern's ends", () => {
  it("has an end for every lesson step an answer can reach", () => {
    const ends = patternEnds();
    for (const q of WHICH_PATTERN)
      for (const a of [q.yes, q.no])
        if (typeof a !== "string") {
          const lesson = getDsaLesson(a.lesson)!;
          expect(ends[a.lesson]?.steps[a.step], `${q.id} → ${a.lesson}#${a.step}`).toEqual({ id: a.step, title: lesson.steps.find((s) => s.id === a.step)!.title, part: lesson.steps.find((s) => s.id === a.step)!.part });
          expect(ends[a.lesson]).toMatchObject({ slug: lesson.slug, topic: lesson.topic, title: lesson.title });
        }
  });

  it("shows the lesson an answer chain ends at", () => {
    const { container } = render(<WhichPattern ends={patternEnds()} />);
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    const dijkstra = getDsaLesson("dijkstra")!;
    const breaks = dijkstra.steps.find((s) => s.id === "breaks")!;
    expect(screen.getByRole("heading", { level: 2, name: dijkstra.topic })).toBeTruthy();
    const open = container.querySelector<HTMLAnchorElement>('a[href="/dsa/dijkstra#breaks"]')!;
    expect(open.textContent).toContain(breaks.title);
    expect(container.textContent).toContain(`Lesson: ${dijkstra.title}`);
    expect(container.textContent).toContain("“breaks” step");
  });
});
