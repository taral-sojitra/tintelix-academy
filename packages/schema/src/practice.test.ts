import { checkQuestions, type Question } from "./index";

const steps = new Map([["caching", ["drowning", "fix", "recap"]]]);
const ok: Question = { id: "hit-rate", lesson: "caching", step: "fix", level: 1, prompt: "?", type: "choice", options: ["a", "b"], answer: 1, why: "b" };

describe("checkQuestions", () => {
  it("accepts good questions", () => {
    expect(checkQuestions([ok], steps)).toEqual([]);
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
});
