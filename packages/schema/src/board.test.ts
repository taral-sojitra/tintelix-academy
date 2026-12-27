import { describe, expect, it } from "vitest";
import { flowShows, faintIn, type BoardFlow } from "./board";

const flow = (over: Partial<BoardFlow> = {}): BoardFlow => ({ path: [{ wire: "a_d", dir: 1, at: "db" }], color: "cyan", ...over });

describe("flowShows", () => {
  it("needs every stop visible, and the start when one is named", () => {
    expect(flowShows(flow(), new Set(["db"]))).toBe(true);
    expect(flowShows(flow({ from: "app" }), new Set(["db"]))).toBe(false);
    expect(flowShows(flow({ from: "app" }), new Set(["app", "db"]))).toBe(true);
    expect(flowShows(flow(), new Set([]))).toBe(false);
  });

  it("needs the node where it fails visible", () => {
    expect(flowShows(flow({ fail: { at: "cache", share: "failPct" } }), new Set(["db"]))).toBe(false);
    expect(flowShows(flow({ fail: { at: "cache", share: "failPct" } }), new Set(["db", "cache"]))).toBe(true);
  });
});

describe("faintIn", () => {
  it("draws an idle wire in every mode unless a window is given", () => {
    expect([0, 3, 9].map((m) => faintIn(flow(), m))).toEqual([true, true, true]);
    expect([1, 2, 3, 4].map((m) => faintIn(flow({ faint: { from: 2 } }), m))).toEqual([false, true, true, true]);
    expect([2, 3, 4].map((m) => faintIn(flow({ faint: { to: 3 } }), m))).toEqual([true, true, false]);
  });
});
