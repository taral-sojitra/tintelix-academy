// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import { ShellLessonView } from "./ShellLessonView";
import { getLinuxLesson } from "@tintelix/content";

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

const input = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Command" });

describe("ShellLessonView and saved progress", () => {
  it("saves the walkthrough step it opens on, so Practice can offer that step's questions", async () => {
    render(<ShellLessonView lesson={getLinuxLesson("file-system")!} />);
    await waitFor(() => expect(saveWalkStep).toHaveBeenCalledWith("linux-file-system", 0));
  });

  it("leaves the learner on their task once they start typing, however late the saved progress arrives", async () => {
    render(<ShellLessonView lesson={getLinuxLesson("file-system")!} />);
    fireEvent.change(input(), { target: { value: "cd /var" } });
    release(["go-to-tmp"]);
    await waitFor(() => expect(screen.getByText("1 of 4 solved")).toBeTruthy());
    expect(screen.getByText("Task 1 of 4")).toBeTruthy();
    expect(input().value).toBe("cd /var");
  });

  it("leaves the learner on their task when they type just after the saved progress lands, before it's drawn", async () => {
    render(<ShellLessonView lesson={getLinuxLesson("file-system")!} />);
    // The saved place, task 2, is set but not yet drawn when the learner types.
    getProgress.mockClear();
    release(["go-to-tmp"]);
    // The page reads its record just after setting the saved place, so once it has, the place is set but not drawn.
    for (let i = 0; i < 50 && !getProgress.mock.calls.length; i++) await Promise.resolve();
    expect(getProgress).toHaveBeenCalled();
    fireEvent.change(input(), { target: { value: "cd /var" } });
    await waitFor(() => expect(screen.getByText("1 of 4 solved")).toBeTruthy());
    expect(screen.getByText("Task 1 of 4")).toBeTruthy();
    expect(input().value).toBe("cd /var");
  });

  it("opens on the first unsolved task when the learner hasn't started", async () => {
    render(<ShellLessonView lesson={getLinuxLesson("file-system")!} />);
    release(["go-to-tmp"]);
    await waitFor(() => expect(screen.getByText("Task 2 of 4")).toBeTruthy());
  });

  describe("a ?task= link", () => {
    afterEach(() => window.history.replaceState(null, "", "/"));

    it("opens the task it names, even when saved progress would pick another", async () => {
      window.history.replaceState(null, "", "/linux/file-system?task=which-linux");
      render(<ShellLessonView lesson={getLinuxLesson("file-system")!} />);
      getProgress.mockClear();
      release(["go-to-tmp"]);
      for (let i = 0; i < 50 && !getProgress.mock.calls.length; i++) await Promise.resolve();
      await waitFor(() => expect(screen.getByText("1 of 4 solved")).toBeTruthy());
      expect(screen.getByText("Task 3 of 4")).toBeTruthy();
    });

    it("drops ?task= from the address once it has opened its task", async () => {
      window.history.replaceState(null, "", "/linux/file-system?task=which-linux#x");
      render(<ShellLessonView lesson={getLinuxLesson("file-system")!} />);
      await waitFor(() => expect(window.location.search).toBe(""));
      expect(window.location.pathname + window.location.hash).toBe("/linux/file-system#x");
    });

    it("ignores a ?task= that names no task", async () => {
      window.history.replaceState(null, "", "/linux/file-system?task=nope");
      render(<ShellLessonView lesson={getLinuxLesson("file-system")!} />);
      release(["go-to-tmp"]);
      await waitFor(() => expect(screen.getByText("Task 2 of 4")).toBeTruthy());
    });
  });
});
