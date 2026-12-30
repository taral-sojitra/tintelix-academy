import { checkQuestions, type Question } from "./index";

const steps = new Map([["caching", ["drowning", "fix", "recap"]]]);
const ok: Question = { id: "hit-rate", lesson: "caching", step: "fix", level: 1, prompt: "?", type: "choice", options: ["a", "b"], answer: 1, why: "b" };

describe("checkQuestions", () => {
  it("accepts good questions", () => {
    expect(checkQuestions([ok], steps)).toEqual([]);
  });

  it("refuses a number question whose 25% margin takes in its common wrong answer", () => {
    const chain: Question = { id: "chain", lesson: "caching", step: "fix", level: 1, prompt: "?", type: "number", answer: 99.5, trap: 99.9, why: "w" };
    expect(checkQuestions([chain], steps)).toEqual(["question chain: its common wrong answer 99.9 is within 25% of 99.5, so it would be marked right"]);
    expect(checkQuestions([{ ...chain, answer: 4990, trap: 1000 }], steps)).toEqual([]);
  });

  it("names each problem with its question", () => {
    const bad: Question[] = [
      { ...ok, id: "no-lesson", lesson: "cdn" },
      { ...ok, id: "no-step", step: "gone" },
      { ...ok, id: "dup" },
      { ...ok, id: "dup" },
      { ...ok, id: "out-of-range", answer: 2 },
      { id: "no-why", lesson: "caching", step: "fix", level: 2, prompt: "?", type: "tradeoff", options: [{ text: "a", why: "x" }, { text: "b", why: "" }], answer: 0 },
      { id: "short-order", lesson: "caching", step: "fix", level: 1, prompt: "?", type: "order", items: ["a", "b"], why: "w" },
      { id: "zero", lesson: "caching", step: "fix", level: 1, prompt: "?", type: "number", answer: 0, why: "w" },
      { id: "infinite", lesson: "caching", step: "fix", level: 1, prompt: "?", type: "number", answer: Number.POSITIVE_INFINITY, why: "w" },
    ];
    expect(checkQuestions(bad, steps)).toEqual([
      "question no-lesson: lesson cdn does not exist",
      "question no-step: lesson caching has no step gone",
      "question dup: duplicate id",
      "question out-of-range: answer 2 is not one of its 2 options",
      "question no-why: invalid (options.1.why)",
      "question short-order: invalid (items)",
      "question zero: the answer must be a finite number other than 0",
      "question infinite: the answer must be a finite number other than 0",
    ]);
  });

  describe("a pattern question", () => {
    const pattern: Question = { id: "spot-01", lesson: "caching", step: "fix", level: 2, prompt: "A statement.", type: "pattern", options: ["caching", "cdn", "sharding", "indexing"], answer: 0, signal: "The signal." };

    it("accepts a pattern question with four lesson options and a signal", () => {
      expect(checkQuestions([pattern], steps)).toEqual([]);
    });

    it("rejects a pattern question with three options or no signal", () => {
      expect(checkQuestions([{ ...pattern, options: ["caching", "cdn", "sharding"] } as Question], steps)).toEqual(["question spot-01: invalid (options)"]);
      expect(checkQuestions([{ ...pattern, signal: "" } as Question], steps)).toEqual(["question spot-01: invalid (signal)"]);
    });

    it("flags a pattern answer that isn't one of its options", () => {
      expect(checkQuestions([{ ...pattern, answer: 4 }], steps)).toEqual(["question spot-01: answer 4 is not one of its 4 options"]);
    });
  });
});
