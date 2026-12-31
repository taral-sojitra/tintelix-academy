// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import { ShellLessonView } from "./ShellLessonView";
import { getLinuxLesson } from "@tintelix/content";

vi.mock("../store", () => ({
  getStore: () => ({ getPref: async () => [], setPref: async () => undefined, saveStep: async () => undefined, saveWalkStep: async () => undefined, getProgress: async () => null }),
}));
// Lesson 1, started on the laptop instead of the server.
vi.mock("@tintelix/content", async (load) => {
  const actual = await load<typeof import("@tintelix/content")>();
  return { ...actual, getLinuxLesson: (slug: string) => ({ ...actual.getLinuxLesson(slug)!, start: { machine: "laptop" } }) };
});

const input = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Command" });
const type = (line: string) => {
  fireEvent.change(input(), { target: { value: line } });
  fireEvent.keyDown(input(), { key: "Enter" });
};
const names = () => [...document.querySelectorAll(".shell-files .fv-name")].map((e) => e.textContent);
const prompt = () => document.querySelector(".sql-work .term-input")!.textContent;

describe("ShellLessonView over ssh", () => {
  it("shows the files of the machine the learner is on, and Ctrl+D logs out", async () => {
    render(<ShellLessonView lesson={getLinuxLesson("file-system")!} />);
    await waitFor(() => expect(prompt()).toContain("dev@laptop:~$"));
    expect(names()).toContain("projects/");
    type("ssh shop-server");
    expect(prompt()).toContain("dev@shop-server:~$");
    expect(names()).toContain("shop/");
    expect(names()).not.toContain("projects/");
    fireEvent.change(input(), { target: { value: "" } });
    fireEvent.keyDown(input(), { key: "d", ctrlKey: true });
    expect(prompt()).toContain("dev@laptop:~$");
    expect(document.querySelector(".sql-work .term-log")!.textContent).toContain("Connection to shop-server closed.");
    expect(names()).toContain("projects/");
  });
});
