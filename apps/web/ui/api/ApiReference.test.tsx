// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { ApiReference } from "./ApiReference";

describe("ApiReference", () => {
  it("lets a path break only after a slash or a dot, so a narrow table wraps paths between their parts, never mid-word", () => {
    const { container } = render(<ApiReference options={{ rpc: true }} />);
    const cells = [...container.querySelectorAll("tbody td:first-child")];
    expect(cells.length).toBeGreaterThan(0);
    for (const td of cells) {
      // Every text run of the path (after the method) ends at a slash or a dot, or ends the path.
      const runs = [...td.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent!.trim()).filter(Boolean);
      for (const run of runs.slice(0, -1)) expect(run).toMatch(/[/.]$/);
      // ...and holds no slash or dot anywhere else: no part of a path runs on past one.
      for (const run of runs) expect(run.slice(0, -1)).not.toMatch(/[/.]/);
      expect(td.querySelectorAll("wbr").length).toBe(runs.length - 1);
    }
    expect(container.textContent).toContain("/tintelix.shop.v1.ProductService/GetProduct");
  });
});
