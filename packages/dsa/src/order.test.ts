import { describe, expect, it } from "vitest";
import { hasPython, otherOrders } from "./check";

/**
 * otherOrders runs every other order of a block of a listing's lines and returns those that still return every case's
 * answer: a guided solve's code checkpoint needs none, so its one order is the only right one.
 */
const swap = {
  ts: `export function diff(a: number, b: number): number {
  const x = a;
  const y = b;
  return x - y;
}`,
  py: `def diff(a, b):
    x = a
    y = b
    return x - y`,
};
const loop = {
  ts: `export function count(n: number): number {
  let i = 0;
  while (i < n) {
    i++;
  }
  return i;
}`,
  py: `def count(n):
    i = 0
    while i < n:
        i += 1
    return i`,
};
const cases = (pairs: [unknown[], unknown][]) => pairs.map(([args, want]) => ({ args, want }));

describe("otherOrders", () => {
  it("finds the order of two independent lines that also works, in TypeScript", () => {
    expect(otherOrders(swap.ts, "ts", 2, 3, cases([[[5, 3], 2]]))).toEqual([[1, 0]]);
  });

  it("counts an order that loops forever, or doesn't parse, as failing, in TypeScript", () => {
    expect(otherOrders(loop.ts, "ts", 3, 5, cases([[[3], 3], [[0], 0]]))).toEqual([]);
  });

  it.skipIf(!hasPython())("does the same in Python, in one process", () => {
    expect(otherOrders(swap.py, "py", 2, 3, cases([[[5, 3], 2]]))).toEqual([[1, 0]]);
    expect(otherOrders(loop.py, "py", 2, 4, cases([[[3], 3], [[0], 0]]))).toEqual([]);
  });

  it("counts an order that runs but doesn't type-check under strict TypeScript as failing", () => {
    // Using found before ruling out undefined runs fine here, but a TypeScript learner's code wouldn't compile.
    const typed = `export function pick(xs: number[]): number {
  const found = xs.find((x) => x > 1);
  if (found === undefined) return -1;
  const n: number = found;
  return n;
}`;
    expect(otherOrders(typed, "ts", 3, 4, cases([[[[1, 2, 3]], 2], [[[0]], -1]]))).toEqual([]);
  });
});
