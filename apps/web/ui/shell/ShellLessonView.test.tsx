// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import { ShellLessonView } from "./ShellLessonView";
import { getLinuxLesson } from "@tintelix/content";

// No saved progress: each test starts on task 1 with nothing solved.
vi.mock("../store", () => ({
  getStore: () => ({ getPref: async () => [], setPref: async () => undefined, saveStep: async () => undefined, saveWalkStep: async () => undefined, getProgress: async () => null }),
}));

const input = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Command" });
const feedback = () => document.querySelector<HTMLElement>(".fb")!;
const type = (line: string) => {
  fireEvent.change(input(), { target: { value: line } });
  fireEvent.keyDown(input(), { key: "Enter" });
};
const taskLog = () => document.querySelector<HTMLElement>(".sql-work .term-log")!;

describe("ShellLessonView", () => {
  it("shows the walkthrough, then task 1 with its starter at the prompt", async () => {
    render(<ShellLessonView lesson={getLinuxLesson("file-system")!} />);
    expect(screen.getByRole("heading", { name: "Walkthrough" })).toBeTruthy();
    expect(screen.getByText("Task 1 of 4")).toBeTruthy();
    await waitFor(() => expect(input().value).toBe("cd /tmp"));
  });

  it("checks after every command and solves the task when the output matches", async () => {
    render(<ShellLessonView lesson={getLinuxLesson("file-system")!} />);
    await waitFor(() => expect(input().value).toBe("cd /tmp"));
    type("cd /tmp");
    expect(feedback().textContent).toContain("The output isn't the one the task wants.");
    type("pwd");
    await waitFor(() => expect(feedback().textContent).toContain("Task solved"));
    expect(screen.getByText("1 of 4 solved")).toBeTruthy();
    expect(taskLog().textContent).toContain("dev@shop-server:/tmp$ pwd");
  });

  it("shows what should print beside what printed", async () => {
    render(<ShellLessonView lesson={getLinuxLesson("file-system")!} />);
    fireEvent.click(screen.getAllByRole("button", { name: /List the programs/ })[0]!);
    await waitFor(() => expect(input().value).toBe("ls /usr"));
    type("ls /usr");
    expect(feedback().querySelector("h3")!.textContent).toBe("Check the output");
    expect(feedback().textContent).toContain("Should print");
    expect(feedback().textContent).toContain("bin  lib  local  sbin  share");
  });

  it("unlocks the solution after a command, and types it at the prompt", async () => {
    render(<ShellLessonView lesson={getLinuxLesson("file-system")!} />);
    await waitFor(() => expect(input().value).toBe("cd /tmp"));
    expect(screen.getByRole("button", { name: "Show solution" }).hasAttribute("disabled")).toBe(true);
    type("ls");
    fireEvent.click(screen.getByRole("button", { name: "Show solution" }));
    fireEvent.click(screen.getByRole("button", { name: "Put it in the terminal" }));
    expect(input().value).toBe("cd /tmp && pwd");
  });

  it("starts a task over with Reset, and keeps each task's terminal apart", async () => {
    render(<ShellLessonView lesson={getLinuxLesson("file-system")!} />);
    await waitFor(() => expect(input().value).toBe("cd /tmp"));
    type("cd /var");
    expect(document.querySelector(".sql-work .term-input")!.textContent).toContain("dev@shop-server:/var$");
    fireEvent.click(screen.getAllByRole("button", { name: /shop's logs/ })[0]!);
    expect(taskLog().textContent).toBe("");
    fireEvent.click(screen.getAllByRole("button", { name: /Move into \/tmp/ })[0]!);
    expect(taskLog().textContent).toContain("cd /var");
    fireEvent.click(screen.getByRole("button", { name: "Start this task over" }));
    expect(taskLog().textContent).toBe("");
    expect(document.querySelector(".sql-work .term-input")!.textContent).toContain("dev@shop-server:~$");
  });

  it("shows > while a heredoc is open and checks only when the command is whole (PR 6)", async () => {
    render(<ShellLessonView lesson={getLinuxLesson("file-system")!} />);
    await waitFor(() => expect(input().value).toBe("cd /tmp"));
    type("cat > /tmp/note <<'EOF'");
    expect(document.querySelector(".sql-work .term-input")!.textContent).toContain("> ");
    expect(document.querySelector(".fb-idle")).toBeTruthy();
    type("hello");
    type("EOF");
    expect(document.querySelector(".fb-idle")).toBeNull();
    expect(taskLog().textContent).toContain("> hello");
  });

  it("Ctrl+C drops unfinished input and shows ^C (PR 6)", async () => {
    render(<ShellLessonView lesson={getLinuxLesson("file-system")!} />);
    await waitFor(() => expect(input().value).toBe("cd /tmp"));
    type("if true");
    fireEvent.keyDown(input(), { key: "c", ctrlKey: true });
    expect(taskLog().textContent).toContain("> ^C");
    expect(document.querySelector(".sql-work .term-input")!.textContent).toContain("dev@shop-server:~$");
  });

  it("Ctrl+C still drops > after Ctrl+L cleared the screen (final review)", async () => {
    render(<ShellLessonView lesson={getLinuxLesson("file-system")!} />);
    await waitFor(() => expect(input().value).toBe("cd /tmp"));
    type("if true");
    fireEvent.keyDown(input(), { key: "l", ctrlKey: true });
    fireEvent.keyDown(input(), { key: "c", ctrlKey: true });
    expect(document.querySelector(".sql-work .term-input")!.textContent).toContain("dev@shop-server:~$");
  });

  it("calls a heredoc's first line unfinished in the breakdown, then explains the whole command (final review)", async () => {
    render(<ShellLessonView lesson={getLinuxLesson("file-system")!} />);
    await waitFor(() => expect(input().value).toBe("cd /tmp"));
    const labels = () => [...document.querySelectorAll(".bd-label")].map((e) => e.textContent);
    type("cat > /tmp/note <<'EOF'");
    expect(labels()).toEqual(["unfinished"]);
    expect(document.querySelector(".bd")!.textContent).not.toContain("syntax error");
    type("hello");
    expect(labels()).toEqual(["unfinished"]);
    type("EOF");
    expect(labels()).toEqual(["command", "redirect", "file", "redirect", "end marker"]);
  });

  it("lets the keyboard reach the files view, which can scroll on a phone", async () => {
    render(<ShellLessonView lesson={getLinuxLesson("file-system")!} />);
    await screen.findByRole("textbox", { name: "Command" });
    const files = document.querySelector<HTMLElement>(".shell-files")!;
    expect(files.tabIndex).toBe(0);
  });
});
