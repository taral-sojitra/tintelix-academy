// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { linuxLessons } from "@tintelix/content";
import { createShell } from "@tintelix/shell";
import { vi } from "vitest";
import type { LinuxTaskContent } from "./data";
import { LinuxTaskCard } from "./LinuxTaskCard";

const lesson = (slug: string) => linuxLessons.find((l) => l.slug === slug)!;
const content = (l = lesson("file-system"), i = 0): LinuxTaskContent => ({ subject: "linux", lessonId: l.id, slug: l.slug, title: l.title, task: l.tasks[i]!, ...(l.start ? { start: l.start } : {}) });
const input = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Command" });
const run = (line: string) => {
  fireEvent.change(input(), { target: { value: line } });
  fireEvent.keyDown(input(), { key: "Enter" });
};

function renderCard(c = content()) {
  const onResult = vi.fn();
  render(<LinuxTaskCard content={c} result={null} onResult={onResult} />);
  return { onResult };
}

describe("a Linux task card", () => {
  it("shows the task, the terminal with its starter, and the lesson's idle feedback", () => {
    renderCard();
    expect(screen.getByText("Task · One tree, starting at /")).toBeTruthy();
    expect(input().value).toBe("cd /tmp");
    expect(screen.getByRole("status").textContent).toBe("Ready: press Enter to run the command at the prompt.");
    expect(screen.getByText("Run a command in the terminal to check it.", { exact: false })).toBeTruthy();
  });

  it("shows the lesson's feedback on a wrong command without marking the card", () => {
    const { onResult } = renderCard();
    run("cd /tmp");
    expect(screen.getByRole("status").textContent).toBe("Not solved yet: the feedback below says why.");
    expect(document.querySelector(".fb:not(.fb-idle)")).toBeTruthy();
    expect(onResult).not.toHaveBeenCalled();
  });

  it("keeps one machine for the card: cd, then pwd, solves the task", () => {
    const { onResult } = renderCard();
    run("cd /tmp");
    run("pwd");
    expect(onResult).toHaveBeenCalledWith(true, "pwd");
    expect(screen.getByRole("status").textContent).toBe("That command solves the task.");
  });

  it("checks a command typed over several lines once it's whole, and records it whole", () => {
    const { onResult } = renderCard(content(lesson("bash-scripting"), 1));
    run("for f in ~/shop/data/*.csv; do");
    expect(onResult).not.toHaveBeenCalled();
    run('wc -l < "$f"; done');
    expect(onResult).toHaveBeenCalledWith(true, 'for f in ~/shop/data/*.csv; do\nwc -l < "$f"; done');
  });

  it("checks a command once its questions are answered, as the lesson does, not while it asks", () => {
    // ssh deploy-key: ssh-keygen asks for a passphrase, and the answer finishes the command; the task wants more.
    const { onResult } = renderCard(content(lesson("ssh"), 2));
    const status = () => screen.getByRole("status").textContent;
    run("ssh-keygen -q -t ed25519 -f ~/.ssh/deploy");
    expect(status()).toBe("Ready: press Enter to run the command at the prompt.");
    run("a-secret-phrase");
    expect(status()).toBe("Not solved yet: the feedback below says why.");
    expect(onResult).not.toHaveBeenCalled();
  });

  it("passes every Linux task's solution typed at its card's prompt", () => {
    let n = 0;
    for (const l of linuxLessons)
      for (let i = 0; i < l.tasks.length; i++) {
        const { onResult } = renderCard(content(l, i));
        run(l.tasks[i]!.solution);
        expect(onResult, `${l.id}/${l.tasks[i]!.id}`).toHaveBeenCalledWith(true, l.tasks[i]!.solution);
        cleanup();
        n++;
      }
    expect(n).toBe(linuxLessons.reduce((k, l) => k + l.tasks.length, 0));
  }, 60_000);

  it("Start this task over gives a fresh machine and keeps the mark", () => {
    const l = lesson("file-system");
    const { onResult } = renderCard();
    run("cd /tmp && pwd");
    expect(onResult).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Start this task over" }));
    expect(input().value).toBe("cd /tmp");
    run("pwd");
    const where = createShell(l.start ?? {}).run("pwd").stdout.trim();
    expect(where).not.toBe("/tmp");
    expect(document.querySelector(".term-log")?.textContent).toContain(where);
    expect(document.querySelector(".term-log")?.textContent).not.toContain("/tmp");
    expect(onResult).toHaveBeenCalledTimes(1);
  });

  it("shows the files behind a Files toggle", () => {
    renderCard();
    const files = document.querySelector<HTMLDetailsElement>("details.px-files")!;
    expect(files.open).toBe(false);
    expect(files.querySelector("summary")?.textContent).toBe("Files");
  });

  it("asks before Show the solution marks the card wrong; Keep trying marks nothing", () => {
    const t = content().task;
    const { onResult } = renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Show the solution" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep trying" }));
    expect(onResult).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Show the solution" }));
    fireEvent.click(screen.getByRole("button", { name: "Show it" }));
    expect(onResult).toHaveBeenCalledWith(false, t.solution);
    expect(input().value).toBe(t.solution);
  });

  it("Ctrl+C on an empty prompt marks nothing", () => {
    const { onResult } = renderCard();
    fireEvent.keyDown(input(), { key: "c", ctrlKey: true });
    expect(onResult).not.toHaveBeenCalled();
  });

  describe("PR 3's leftovers", () => {
    const status = () => screen.getByRole("status").textContent;

    it("records only the command when a program asked a question, not the answer", () => {
      // ssh asks before trusting a new name for the server; "yes" finishes the command, which solves remote-count.
      const { onResult } = renderCard(content(lesson("ssh"), 0));
      run("ssh api.tintelix.app 'wc -l < ~/shop/data/customers.csv'");
      expect(onResult).not.toHaveBeenCalled();
      run("yes");
      expect(onResult).toHaveBeenCalledWith(true, "ssh api.tintelix.app 'wc -l < ~/shop/data/customers.csv'");
    });

    it("Show the solution mid-command clears the unfinished line, so Enter runs the solution", () => {
      renderCard();
      run('echo "where');
      fireEvent.click(screen.getByRole("button", { name: "Show the solution" }));
      fireEvent.click(screen.getByRole("button", { name: "Show it" }));
      expect(input().value).toBe("cd /tmp && pwd");
      fireEvent.keyDown(input(), { key: "Enter" });
      expect(status()).toBe("That command solves the task.");
    });

    it("Ctrl+L and Ctrl+D mark nothing", () => {
      const { onResult } = renderCard();
      run("ls");
      fireEvent.keyDown(input(), { key: "l", ctrlKey: true });
      expect(document.querySelector(".term-log")?.textContent ?? "").toBe("");
      fireEvent.change(input(), { target: { value: "" } });
      fireEvent.keyDown(input(), { key: "d", ctrlKey: true });
      expect(onResult).not.toHaveBeenCalled();
    });

    it("Start this task over at the > prompt gives a fresh prompt", () => {
      renderCard();
      run('echo "where');
      fireEvent.click(screen.getByRole("button", { name: "Start this task over" }));
      run("pwd");
      expect(status()).toBe("Not solved yet: the feedback below says why.");
    });

    it("checks a command typed inside an ssh session on the server", () => {
      const { onResult } = renderCard(content(lesson("ssh"), 0));
      run("ssh shop-server");
      run("wc -l < ~/shop/data/customers.csv");
      expect(onResult).toHaveBeenCalledWith(true, "wc -l < ~/shop/data/customers.csv");
    });
  });
});
