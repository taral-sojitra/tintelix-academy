import { trace } from "@tintelix/dsa";
import { sortSweep } from "./algo";

describe("lesson 22 sort and sweep", () => {
  it("counts the same steps whatever the engine's built-in sort does", () => {
    const input = { bookings: [[1, 2], [4, 5], [7, 8], [10, 11], [13, 15], [14, 17], [16, 18], [17, 20]] };
    const steps = () => trace(sortSweep, input).frames.at(-1)!.steps;
    const before = steps();
    const real = Array.prototype.sort;
    // Another engine's sort may make more comparisons than this one's.
    Array.prototype.sort = function (this: unknown[], cmp?: (a: unknown, b: unknown) => number) {
      if (cmp) for (let i = 1; i < this.length; i++) cmp(this[i - 1], this[i]);
      return real.call(this, cmp);
    } as typeof real;
    try {
      expect(steps()).toBe(before);
    } finally {
      Array.prototype.sort = real;
    }
  });
});
