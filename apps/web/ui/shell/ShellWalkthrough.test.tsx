// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { getLinuxLesson } from "@tintelix/content";
import { ShellWalkthrough } from "./ShellWalkthrough";

const lesson = getLinuxLesson("file-system")!;
const panel = (c: HTMLElement, name: string) => c.querySelector<HTMLElement>(`[data-panel='${name}']`);
const next = () => fireEvent.click(screen.getByRole("button", { name: "Next" }));

afterEach(() => window.history.replaceState(null, "", "/"));

describe("ShellWalkthrough", () => {
  it("reports the step it's on, and each step moved to", async () => {
    const seen: number[] = [];
    render(<ShellWalkthrough lesson={lesson} onStep={(i) => seen.push(i)} />);
    await waitFor(() => expect(seen).toContain(0));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(seen).toContain(1));
  });

  it("opens on the file view for a concept step", () => {
    const { container } = render(<ShellWalkthrough lesson={lesson} />);
    expect(screen.getByText("Step 1 of 8")).toBeTruthy();
    expect(panel(container, "files")!.textContent).toContain("home");
    expect(panel(container, "terminal")).toBeNull();
  });

  it("runs a step's commands and shows the terminal, files and breakdown", () => {
    const { container } = render(<ShellWalkthrough lesson={lesson} />);
    next();
    expect(container.querySelector(".walk-tag")!.textContent).toBe("Command");
    const term = panel(container, "terminal")!;
    expect(term.textContent).toContain("dev@shop-server:~$ ls /");
    expect(term.textContent).toContain("bin   dev  home");
    expect(panel(container, "files")).not.toBeNull();
    expect(panel(container, "breakdown")!.textContent).toContain("the root: the top of the tree");
  });

  it("covers the terminal and files until the prediction is answered", () => {
    const { container } = render(<ShellWalkthrough lesson={lesson} />);
    for (let i = 0; i < 4; i++) next();
    expect(container.querySelector(".walk-tag")!.textContent).toBe("Predict");
    expect(panel(container, "terminal")!.textContent).toContain("Answer the question above");
    expect(panel(container, "files")!.textContent).toContain("Answer the question above");
    fireEvent.click(screen.getByRole("button", { name: "2" }));
    expect(panel(container, "terminal")!.textContent).toContain("access.log  error.log");
  });

  it("splits the last command into labelled parts", () => {
    const { container } = render(<ShellWalkthrough lesson={lesson} />);
    for (let i = 0; i < 5; i++) next();
    const chips = [...panel(container, "breakdown")!.querySelectorAll("code")].map((c) => c.textContent);
    expect(chips).toEqual(["which", "ls", "cat"]);
  });

  it("opens a linked step", () => {
    window.history.replaceState(null, "", "/linux/file-system?step=roots-home");
    const { container } = render(<ShellWalkthrough lesson={lesson} />);
    expect(screen.getByText("Step 7 of 8")).toBeTruthy();
    expect(panel(container, "terminal")!.textContent).toContain("listing it needs root, and you are dev.");
  });

  it("lets the keyboard reach each panel, which can scroll on a phone", () => {
    const { container } = render(<ShellWalkthrough lesson={lesson} />);
    const panels = [...container.querySelectorAll<HTMLElement>(".walk-panel")];
    expect(panels.length).toBeGreaterThan(0);
    for (const p of panels) expect(p.tabIndex).toBe(0);
  });

  it("leaves the arrow keys to a panel that has focus, so it can scroll", () => {
    const { container } = render(<ShellWalkthrough lesson={lesson} />);
    const count = () => container.querySelector(".walk-count")!.textContent;
    const before = count();
    const files = panel(container, "files")!;
    files.focus();
    fireEvent.keyDown(files, { key: "ArrowRight" });
    expect(count()).toBe(before);
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    expect(count()).not.toBe(before);
  });
});
