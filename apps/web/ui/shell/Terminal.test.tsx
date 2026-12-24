// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { createShell, type RunResult } from "@tintelix/shell";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { useState } from "react";
import { Terminal, Transcript } from "./Terminal";

function Harness({ entries, onSubmit, onClear }: { entries: RunResult[]; onSubmit: (l: string) => void; onClear?: () => void }) {
  const [value, setValue] = useState("");
  return <Terminal entries={entries} prompt="dev@shop-server:~$ " value={value} onChange={setValue} onSubmit={onSubmit} onClear={onClear ?? (() => {})} label="Command" />;
}

const input = () => screen.getByRole("textbox", { name: "Command" }) as HTMLInputElement;

describe("Transcript", () => {
  it("marks grep's matches without changing the text it printed (Review Focus 5)", () => {
    const sh = createShell();
    const entry = sh.run("grep -n Earbuds shop/data/products.csv");
    const { container } = render(<Transcript entries={[entry]} />);
    expect([...container.querySelectorAll("mark.t-match")].map((m) => m.textContent)).toEqual(["Earbuds"]);
    const printed = [...container.querySelectorAll("li > :not(.t-prompt):not(.t-line)")].map((n) => n.textContent).join("");
    expect(printed).toBe(entry.stdout);
    expect(readFileSync(join(__dirname, "shell.css"), "utf8")).toMatch(/\.term \.t-match\s*\{[^}]*font-weight/);
  });
});

describe("Terminal", () => {
  it("submits the typed line on Enter and empties the prompt", () => {
    const onSubmit = vi.fn();
    render(<Harness entries={[]} onSubmit={onSubmit} />);
    fireEvent.change(input(), { target: { value: "pwd" } });
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledWith("pwd");
    expect(input().value).toBe("");
  });

  it("walks back through earlier lines with the arrow keys", () => {
    const sh = createShell();
    render(<Harness entries={[sh.run("pwd"), sh.run("ls /")]} onSubmit={() => {}} />);
    fireEvent.keyDown(input(), { key: "ArrowUp" });
    expect(input().value).toBe("ls /");
    fireEvent.keyDown(input(), { key: "ArrowUp" });
    expect(input().value).toBe("pwd");
    fireEvent.keyDown(input(), { key: "ArrowDown" });
    fireEvent.keyDown(input(), { key: "ArrowDown" });
    expect(input().value).toBe("");
  });

  it("clears with Ctrl+L and empties the line with Ctrl+C", () => {
    const onClear = vi.fn();
    render(<Harness entries={[]} onSubmit={() => {}} onClear={onClear} />);
    fireEvent.keyDown(input(), { key: "l", ctrlKey: true });
    expect(onClear).toHaveBeenCalled();
    fireEvent.change(input(), { target: { value: "ls -la" } });
    fireEvent.keyDown(input(), { key: "c", ctrlKey: true });
    expect(input().value).toBe("");
  });

  it("runs a pasted block line by line, dropping \\r (Review Focus 4)", () => {
    const onSubmit = vi.fn();
    render(<Harness entries={[]} onSubmit={onSubmit} />);
    fireEvent.paste(input(), { clipboardData: { getData: () => "pwd\r\nls" } });
    expect(onSubmit.mock.calls).toEqual([["pwd"], ["ls"]]);
  });

  it("keeps a pasted heredoc's blank lines, and calls onInterrupt on Ctrl+C (PR 6)", () => {
    const onSubmit = vi.fn();
    const onInterrupt = vi.fn();
    render(<Terminal entries={[]} prompt="$ " value="" onChange={() => {}} onSubmit={onSubmit} onClear={() => {}} onInterrupt={onInterrupt} label="Command" />);
    fireEvent.paste(input(), { clipboardData: { getData: () => "cat <<EOF\na\n\nb\nEOF\n" } });
    expect(onSubmit.mock.calls).toEqual([["cat <<EOF"], ["a"], [""], ["b"], ["EOF"]]);
    fireEvent.keyDown(input(), { key: "c", ctrlKey: true });
    expect(onInterrupt).toHaveBeenCalledTimes(1);
  });

  it("shows each past line with its prompt, errors and notes styled apart", () => {
    const { container } = render(<Harness entries={[createShell().run("cat /etc/shadow")]} onSubmit={() => {}} />);
    expect(container.querySelector(".term-log li")!.textContent).toContain("dev@shop-server:~$ cat /etc/shadow");
    expect(container.querySelector(".t-err")!.textContent).toBe("cat: /etc/shadow: Permission denied\n");
    expect(container.querySelector(".t-note")!.textContent).toContain("reading it needs root or group shadow");
  });

  it("never scrolls the page: on load it stays put, and new output scrolls only the terminal box", () => {
    const intoView = vi.fn();
    Element.prototype.scrollIntoView = intoView;
    const sh = createShell();
    const { container, rerender } = render(<Terminal entries={[sh.run("pwd")]} prompt="$ " value="" onChange={() => {}} onSubmit={() => {}} onClear={() => {}} label="Command" />);
    const box = container.querySelector<HTMLElement>(".term")!;
    Object.defineProperty(box, "scrollHeight", { value: 640, configurable: true });
    expect(intoView).not.toHaveBeenCalled();
    expect(box.scrollTop).toBe(0);
    rerender(<Terminal entries={[sh.run("pwd"), sh.run("ls")]} prompt="$ " value="" onChange={() => {}} onSubmit={() => {}} onClear={() => {}} label="Command" />);
    expect(intoView).not.toHaveBeenCalled();
    expect(box.scrollTop).toBe(640);
  });

  describe("the pager less opens", () => {
    const LOG = "/var/log/shop/access.log";
    const setup = () => {
      const sh = createShell();
      const logLines = sh.run(`cat ${LOG}`).stdout.split("\n");
      const less = sh.run(`less ${LOG}`);
      return { sh, logLines, less };
    };
    const screenText = (c: HTMLElement) => c.querySelector(".term-pager pre")!.textContent!;
    const status = (c: HTMLElement) => c.querySelector(".term-pager .t-status")!.textContent!;
    const key = (k: string) => fireEvent.keyDown(input(), { key: k });

    it("opens on a new less line, a page at a time, and q closes it", () => {
      const { logLines, less } = setup();
      const { container, rerender } = render(<Harness entries={[]} onSubmit={() => {}} />);
      rerender(<Harness entries={[less]} onSubmit={() => {}} />);
      expect(screenText(container).split("\n")[0]).toBe(logLines[0]);
      expect(screenText(container).split("\n")).toHaveLength(22);
      expect(status(container)).toBe(LOG);
      key(" ");
      expect(screenText(container).split("\n")[0]).toBe(logLines[22]);
      expect(status(container)).toBe(":");
      key("b");
      expect(screenText(container).split("\n")[0]).toBe(logLines[0]);
      key("j");
      expect(screenText(container).split("\n")[0]).toBe(logLines[1]);
      key("G");
      expect(status(container)).toBe("(END)");
      expect(screenText(container).split("\n").at(-1)).toBe(logLines[47]);
      key("g");
      expect(screenText(container).split("\n")[0]).toBe(logLines[0]);
      key("q");
      expect(container.querySelector(".term-pager")).toBeNull();
      expect(container.querySelector(".term-input")).not.toBeNull();
    });

    it("can be paged and closed by tapping, for phones, and lets Tab leave (final review)", () => {
      const { logLines, less } = setup();
      const { container, rerender } = render(<Harness entries={[]} onSubmit={() => {}} />);
      rerender(<Harness entries={[less]} onSubmit={() => {}} />);
      fireEvent.click(screen.getByRole("button", { name: "Next page" }));
      expect(screenText(container).split("\n")[0]).toBe(logLines[22]);
      fireEvent.click(screen.getByRole("button", { name: "Back" }));
      expect(screenText(container).split("\n")[0]).toBe(logLines[0]);
      expect(fireEvent.keyDown(input(), { key: "Tab" })).toBe(true);
      fireEvent.click(screen.getByRole("button", { name: "Quit" }));
      expect(container.querySelector(".term-pager")).toBeNull();
    });

    it("keeps typed keys out of the prompt while it's open", () => {
      const { less } = setup();
      const onSubmit = vi.fn();
      const { rerender } = render(<Harness entries={[]} onSubmit={onSubmit} />);
      rerender(<Harness entries={[less]} onSubmit={onSubmit} />);
      fireEvent.change(input(), { target: { value: "x" } });
      expect(input().value).toBe("");
      key("Enter");
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it("closes for a newer line, and never reopens when the terminal comes back (Review Focus 4)", () => {
      const { sh, less } = setup();
      const { container, rerender, unmount } = render(<Harness entries={[]} onSubmit={() => {}} />);
      rerender(<Harness entries={[less]} onSubmit={() => {}} />);
      rerender(<Harness entries={[less, sh.run("pwd")]} onSubmit={() => {}} />);
      expect(container.querySelector(".term-pager")).toBeNull();
      unmount();
      const again = render(<Harness entries={[less]} onSubmit={() => {}} />);
      expect(again.container.querySelector(".term-pager")).toBeNull();
      fireEvent.change(input(), { target: { value: "ls" } });
      expect(input().value).toBe("ls");
    });

    it("shows the first page in a read-only transcript, as a snapshot", () => {
      const { logLines, less } = setup();
      const { container } = render(<Transcript entries={[less]} snapshots />);
      expect(screenText(container).split("\n")[0]).toBe(logLines[0]);
      expect(status(container)).toBe(LOG);
      expect(render(<Transcript entries={[less]} />).container.querySelector(".term-pager")).toBeNull();
    });
  });
});
