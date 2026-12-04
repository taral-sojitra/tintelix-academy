import { describe, expect, it } from "vitest";
import type { InputSpec } from "@tintelix/schema";
import { argsFor, checkValue, formatInput, parseInput } from "./input";

const spec: InputSpec = {
  nums: { kind: "ints", label: "Numbers", min: -99, max: 99, length: [0, 16] },
  target: { kind: "int", label: "Target", min: -198, max: 198 },
};

describe("parseInput", () => {
  it("reads numbers split by commas or spaces", () => {
    expect(parseInput(spec, { nums: "3, 8, 1", target: "10" })).toEqual({ ok: true, value: { nums: [3, 8, 1], target: 10 } });
    expect(parseInput(spec, { nums: "3 8  1", target: " 10 " })).toEqual({ ok: true, value: { nums: [3, 8, 1], target: 10 } });
  });
  it("reads an empty list when the length allows it", () => {
    expect(parseInput(spec, { nums: "  ", target: "5" })).toEqual({ ok: true, value: { nums: [], target: 5 } });
  });
  it("names the value that isn't a whole number", () => {
    expect(parseInput(spec, { nums: "3, x", target: "1" })).toEqual({ ok: false, errors: { nums: "“x” isn't a whole number." } });
    expect(parseInput(spec, { nums: "1", target: "abc" })).toEqual({ ok: false, errors: { target: "“abc” isn't a whole number." } });
    expect(parseInput(spec, { nums: "1.5", target: "1" })).toEqual({ ok: false, errors: { nums: "“1.5” isn't a whole number." } });
  });
  it("keeps lists short enough to fit", () => {
    const r = parseInput(spec, { nums: Array.from({ length: 17 }, () => "1").join(","), target: "1" });
    expect(r).toEqual({ ok: false, errors: { nums: "Keep it to 16 numbers so every cell fits." } });
  });
  it("keeps values in range", () => {
    expect(parseInput(spec, { nums: "120", target: "1" })).toEqual({ ok: false, errors: { nums: "Keep each number between −99 and 99: 120 is outside." } });
    expect(parseInput(spec, { nums: "1", target: "500" })).toEqual({ ok: false, errors: { target: "Keep it between −198 and 198." } });
  });
  it("asks for sorted and distinct numbers when the lesson needs them", () => {
    const s: InputSpec = { nums: { kind: "ints", label: "Numbers", min: 0, max: 9, length: [2, 8], sorted: true, distinct: true } };
    expect(parseInput(s, { nums: "7, 3" })).toEqual({ ok: false, errors: { nums: "The numbers need to be sorted: 7 comes before 3." } });
    expect(parseInput(s, { nums: "2, 4, 4" })).toEqual({ ok: false, errors: { nums: "Each number can appear once: 4 is there twice." } });
    expect(parseInput(s, { nums: "2" })).toEqual({ ok: false, errors: { nums: "Give at least 2 numbers." } });
  });
});

describe("formatInput, argsFor and checkValue", () => {
  it("round-trips a value through the form", () => {
    const value = { nums: [3, 8, 1], target: 10 };
    expect(parseInput(spec, formatInput(spec, value))).toEqual({ ok: true, value });
  });
  it("lists arguments in the order the spec names its fields", () => {
    expect(argsFor(spec, { target: 10, nums: [1] })).toEqual([[1], 10]);
  });
  it("checks a preset's value against the spec", () => {
    expect(checkValue(spec, { nums: [1, 2], target: 3 })).toEqual([]);
    expect(checkValue(spec, { nums: [1, 200], target: 3 })).toEqual(["nums: Keep each number between −99 and 99: 200 is outside."]);
    expect(checkValue(spec, { nums: [1] })).toEqual(["target: missing"]);
  });
});

describe("text fields", () => {
  const words: InputSpec = { s: { kind: "text", label: "Word", alphabet: "a-z", length: [0, 24] } };
  it("reads lowercase letters, trimmed", () => {
    expect(parseInput(words, { s: "  racecar " })).toEqual({ ok: true, value: { s: "racecar" } });
    expect(parseInput(words, { s: "" })).toEqual({ ok: true, value: { s: "" } });
  });
  it("names a character outside the alphabet", () => {
    expect(parseInput(words, { s: "Race" })).toEqual({ ok: false, errors: { s: "Use the letters a to z only: “R” isn't one." } });
    expect(parseInput(words, { s: "a b" })).toEqual({ ok: false, errors: { s: "Use the letters a to z only: “ ” isn't one." } });
  });
  it("keeps text short enough to fit", () => {
    expect(parseInput(words, { s: "a".repeat(25) })).toEqual({ ok: false, errors: { s: "Keep it to 24 letters so every cell fits." } });
    expect(checkValue(words, { s: "abc" })).toEqual([]);
    expect(formatInput(words, { s: "abc" })).toEqual({ s: "abc" });
  });
});

describe("bracket text fields", () => {
  const spec: InputSpec = { s: { kind: "text", label: "Brackets", alphabet: "brackets", length: [0, 16] } };
  it("reads brackets and names anything else", () => {
    expect(parseInput(spec, { s: " {[()]} " })).toEqual({ ok: true, value: { s: "{[()]}" } });
    expect(parseInput(spec, { s: "(a)" })).toEqual({ ok: false, errors: { s: "Use only the brackets ( ) [ ] { }: “a” isn't one." } });
    expect(parseInput(spec, { s: "()".repeat(9) })).toEqual({ ok: false, errors: { s: "Keep it to 16 brackets so every cell fits." } });
  });
});

describe("tree fields", () => {
  const spec: InputSpec = { tree: { kind: "tree", label: "Tree", nodes: [0, 15], min: -99, max: 99 } };
  it("reads LeetCode's level order, with null for a missing child", () => {
    expect(parseInput(spec, { tree: "4, 2, 6, null, 3" })).toEqual({ ok: true, value: { tree: [4, 2, 6, null, 3] } });
    expect(parseInput(spec, { tree: "" })).toEqual({ ok: true, value: { tree: [] } });
    expect(parseInput(spec, { tree: "1, null, 2, null, null" })).toEqual({ ok: true, value: { tree: [1, null, 2] } });
    expect(formatInput(spec, { tree: [1, null, 2] })).toEqual({ tree: "1, null, 2" });
  });
  it("names what's wrong", () => {
    expect(parseInput(spec, { tree: "1, x" })).toEqual({ ok: false, errors: { tree: "“x” isn't a whole number or null." } });
    expect(parseInput(spec, { tree: "null, 1" })).toEqual({ ok: false, errors: { tree: "The first value is the root, so it can't be null." } });
    expect(parseInput(spec, { tree: "1, null, null, 4" })).toEqual({ ok: false, errors: { tree: "4 has no node above it to hang from." } });
    expect(parseInput(spec, { tree: "1, 200" })).toEqual({ ok: false, errors: { tree: "Keep each value between −99 and 99: 200 is outside." } });
    expect(parseInput(spec, { tree: Array.from({ length: 16 }, (_, i) => i).join(", ") })).toEqual({ ok: false, errors: { tree: "Keep it to 15 nodes so the tree fits." } });
    expect(checkValue(spec, { tree: [1, null, null, 4] })).toEqual(["tree: 4 has no node above it to hang from."]);
  });
});

describe("word list fields", () => {
  const spec: InputSpec = { words: { kind: "words", label: "Words", count: [0, 8], wordLength: [1, 8] } };
  it("reads lowercase words separated by commas or spaces", () => {
    expect(parseInput(spec, { words: " car, cat  dog " })).toEqual({ ok: true, value: { words: ["car", "cat", "dog"] } });
    expect(parseInput(spec, { words: "" })).toEqual({ ok: true, value: { words: [] } });
    expect(formatInput(spec, { words: ["car", "cat"] })).toEqual({ words: "car, cat" });
  });
  it("names what's wrong", () => {
    expect(parseInput(spec, { words: "car, Cat" })).toEqual({ ok: false, errors: { words: "Use the letters a to z only: “Cat” has something else." } });
    expect(parseInput(spec, { words: "car, car" })).toEqual({ ok: false, errors: { words: "“car” appears twice." } });
    expect(parseInput(spec, { words: "internals" })).toEqual({ ok: false, errors: { words: "Keep each word to 8 letters: “internals” has 9." } });
    expect(parseInput(spec, { words: "a b c d e f g h i" })).toEqual({ ok: false, errors: { words: "Keep it to 8 words." } });
  });
});

describe("grid fields", () => {
  const spec: InputSpec = { grid: { kind: "grid", label: "Grid", rows: [1, 6], cols: [1, 8], cells: "01" } };
  it("reads rows separated by spaces, commas or slashes", () => {
    expect(parseInput(spec, { grid: "110 / 011, 001" })).toEqual({ ok: true, value: { grid: ["110", "011", "001"] } });
    expect(formatInput(spec, { grid: ["110", "011"] })).toEqual({ grid: "110 011" });
  });
  it("names what's wrong", () => {
    expect(parseInput(spec, { grid: "120" })).toEqual({ ok: false, errors: { grid: "Use only 0 and 1: “2” isn't one." } });
    expect(parseInput(spec, { grid: "110 01" })).toEqual({ ok: false, errors: { grid: "Every row needs the same length: row 2 has 2 cells, row 1 has 3." } });
    expect(parseInput(spec, { grid: "1 1 1 1 1 1 1" })).toEqual({ ok: false, errors: { grid: "Keep it to 6 rows." } });
    expect(parseInput(spec, { grid: "111111111" })).toEqual({ ok: false, errors: { grid: "Keep each row to 8 cells." } });
    expect(parseInput(spec, { grid: "" })).toEqual({ ok: false, errors: { grid: "Give at least 1 row." } });
  });
});

describe("graph fields", () => {
  const directed: InputSpec = { g: { kind: "graph", label: "Graph", nodes: [0, 8], edges: [0, 10], weighted: false, directed: true } };
  const weighted: InputSpec = { g: { kind: "graph", label: "Roads", nodes: [0, 8], edges: [0, 12], weighted: true, directed: false } };
  it("reads edges like 0>1, with lone node numbers allowed", () => {
    expect(parseInput(directed, { g: "0>1, 1>2 4" })).toEqual({ ok: true, value: { g: { nodes: 5, edges: [[0, 1], [1, 2]] } } });
    expect(parseInput(directed, { g: "" })).toEqual({ ok: true, value: { g: { nodes: 0, edges: [] } } });
    expect(parseInput(weighted, { g: "0-1:4, 1-2:1" })).toEqual({ ok: true, value: { g: { nodes: 3, edges: [[0, 1, 4], [1, 2, 1]] } } });
    expect(formatInput(directed, { g: { nodes: 5, edges: [[0, 1], [1, 2]] } })).toEqual({ g: "0>1, 1>2, 3, 4" });
    expect(formatInput(weighted, { g: { nodes: 2, edges: [[0, 1, 4]] } })).toEqual({ g: "0-1:4" });
  });
  it("names what's wrong", () => {
    expect(parseInput(directed, { g: "0>1, 1-2" })).toEqual({ ok: false, errors: { g: "“1-2” isn't an edge like 0>1." } });
    expect(parseInput(weighted, { g: "0-1" })).toEqual({ ok: false, errors: { g: "“0-1” needs a weight, like 0-1:4." } });
    expect(parseInput(directed, { g: "2>2" })).toEqual({ ok: false, errors: { g: "An edge needs two different nodes: 2>2." } });
    expect(parseInput(directed, { g: "0>1, 0>1" })).toEqual({ ok: false, errors: { g: "0>1 appears twice." } });
    expect(parseInput(directed, { g: "0>9" })).toEqual({ ok: false, errors: { g: "Number the nodes 0 to 7: 9 is too big." } });
    expect(parseInput(weighted, { g: "0-1:0" })).toEqual({ ok: false, errors: { g: "Weights go from 1 to 99: 0-1:0." } });
  });
  it("takes the weight range a field sets, negatives included, and writes a minus sign back", () => {
    const signed: InputSpec = { g: { kind: "graph", label: "Roads", nodes: [1, 8], edges: [0, 12], weighted: true, directed: true, weights: [-9, 99] } };
    expect(parseInput(signed, { g: "0>1:2, 2>1:-4" })).toEqual({ ok: true, value: { g: { nodes: 3, edges: [[0, 1, 2], [2, 1, -4]] } } });
    expect(parseInput(signed, { g: "0>1:-10" })).toEqual({ ok: false, errors: { g: "Weights go from −9 to 99: 0>1:−10." } });
    expect(formatInput(signed, { g: { nodes: 3, edges: [[2, 1, -4]] } })).toEqual({ g: "2>1:-4, 0" });
  });
});

describe("intervals fields", () => {
  const spec: InputSpec = { iv: { kind: "intervals", label: "Bookings", count: [0, 4], min: 0, max: 20 } };
  it("reads intervals like 1-3, in the order given", () => {
    expect(parseInput(spec, { iv: "2-6, 1-3, 9-9" })).toEqual({ ok: true, value: { iv: [[2, 6], [1, 3], [9, 9]] } });
    expect(parseInput(spec, { iv: "" })).toEqual({ ok: true, value: { iv: [] } });
    expect(formatInput(spec, { iv: [[2, 6], [1, 3]] })).toEqual({ iv: "2-6, 1-3" });
  });
  it("names what's wrong", () => {
    expect(parseInput(spec, { iv: "1-3, 4" })).toEqual({ ok: false, errors: { iv: "“4” isn't an interval like 1-3." } });
    expect(parseInput(spec, { iv: "6-2" })).toEqual({ ok: false, errors: { iv: "An interval can't end before it starts: 6-2." } });
    expect(parseInput(spec, { iv: "1-30" })).toEqual({ ok: false, errors: { iv: "Keep the numbers from 0 to 20: 1-30." } });
    expect(parseInput(spec, { iv: "1-2, 3-4, 5-6, 7-8, 9-10" })).toEqual({ ok: false, errors: { iv: "Keep it to 4 intervals." } });
  });
});
