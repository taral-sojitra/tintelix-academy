import { describe, expect, it } from "vitest";
import { parseListing, trace } from "@tintelix/dsa";
import { runTsListing } from "@tintelix/dsa/check";
import { listings } from "./dijkstra/listings";
import { rotated } from "./binary-search/algo";
import { getDsaLesson } from "../index";
import { everyRoad } from "./dijkstra/algo";
import { dedupe } from "./two-pointers/algo";

const notes = (t: ReturnType<typeof trace>) => t.frames.map((f) => f.note);
const roads = (edges: number[][], nodes: number) => ({ roads: { nodes, edges } });

describe("Bellman-Ford with a loop of roads that saves time", () => {
  const loop = trace(everyRoad, roads([[0, 1, 1], [1, 2, -5], [2, 1, 1]], 3));

  it("checks one more round, finds the loop, and gives no quickest times", () => {
    expect(notes(loop).at(-1)).toBe("A loop of roads saves time on every pass, so no time is ever quickest");
    expect(loop.result).toBeNull();
  });

  it("and so does the TypeScript listing", () => {
    const code = parseListing(listings.rounds.ts, "ts").code;
    expect(runTsListing(code, [{ nodes: 3, edges: [[0, 1, 1], [1, 2, -5], [2, 1, 1]] }])).toBeNull();
    expect(runTsListing(code, [{ nodes: 3, edges: [[0, 1, 4], [1, 2, -2], [0, 2, 5]] }])).toEqual([0, 4, 2]);
  });

  it("still ends as before when the times settle", () => {
    const fine = trace(everyRoad, roads([[0, 1, 4], [1, 2, -2], [0, 2, 5]], 3));
    expect(notes(fine).at(-1)).toBe("Every road checked until nothing improves");
    expect(fine.result).toEqual([0, 4, 2]);
  });

  it("doesn't claim that n − 1 rounds always do, or that it copes, without the loop's catch", () => {
    const lesson = getDsaLesson("dijkstra")!;
    const words = [...lesson.steps.flatMap((s) => s.text), ...lesson.cheatsheet.flatMap((c) => c.text)].join(" ");
    expect(words).not.toMatch(/rounds always do|it copes/);
    expect(words).toMatch(/loop/);
  });
});

describe("Cheapest Flights hint", () => {
  it("says to work each round from the last round's prices, so one round can't chain two flights", () => {
    const practice = getDsaLesson("dijkstra")!.steps.find((s) => s.id === "practice")!;
    expect(practice.text.join(" ")).toMatch(/copy of the last round's prices/);
  });
});

describe("rotated search on repeated numbers", () => {
  it("warns that repeats can hide which half is sorted", () => {
    expect(notes(trace(rotated, { nums: [1, 3, 1, 1, 1], target: 3 }))[0]).toBe("Repeated numbers can hide which half is sorted, so this can miss");
  });
});

describe("remove duplicates on numbers that aren't sorted", () => {
  it("warns that a repeat away from its twin is kept twice", () => {
    expect(notes(trace(dedupe, { nums: [1, 2, 1], target: 0 }))[0]).toBe("These numbers aren't sorted, so a repeat that isn't next to its twin is kept twice");
    expect(notes(trace(dedupe, { nums: [1, 1, 2], target: 0 }))[0]).toBe("The first number is always kept; w is where the next new number goes");
  });
});
