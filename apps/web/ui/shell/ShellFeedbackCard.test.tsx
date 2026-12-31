// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ShellFeedbackCard } from "./ShellFeedbackCard";

afterEach(cleanup);

const PS = "USER  PID %CPU %MEM    VSZ   RSS TTY  STAT START TIME COMMAND\nroot    1  0.0  0.1 167744 11840 ?    Ss   09:00 0:01 /sbin/init";

describe("the Linux feedback card", () => {
  it("keeps printed output in its columns: a box that scrolls sideways and the keyboard can reach", () => {
    render(<ShellFeedbackCard feedback={{ ok: false, kind: "output", message: "It prints something else.", want: PS, got: "root 1" }} />);
    for (const name of ["Should print", "Printed"]) {
      const box = screen.getByRole("region", { name });
      expect(box.tagName).toBe("PRE");
      expect(box.tabIndex).toBe(0);
      expect(box.classList.contains("term-out")).toBe(true);
    }
    // Output keeps its lines (ps, ls -l columns); only requests and commands wrap.
    const css = readFileSync(join(__dirname, "../api/api.css"), "utf8");
    expect(css).toMatch(/\.api-msg\.term-out\s*\{[^}]*white-space:\s*pre;[^}]*overflow-x:\s*auto/);
  });
});
