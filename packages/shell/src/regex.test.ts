import { describe, expect, it } from "vitest";
import { compileGrep } from "./regex";

const base = { extended: false, fixed: false, ignoreCase: false, word: false, line: false };
const test = (p: string, text: string, o: Partial<typeof base> = {}) => {
  const re = compileGrep([p], { ...base, ...o });
  if (typeof re === "string") return re;
  re.lastIndex = 0;
  return re.test(text);
};

describe("compileGrep", () => {
  it("reads GNU's basic syntax: ( | + ? { are plain, their backslashed forms special (Review Focus 2)", () => {
    expect([test("(keep", "(keep it)"), test("a|b", "a|b"), test("a+", "aa+"), test("x?", "x?")]).toEqual([true, true, true, true]);
    expect([test("POST\\|500", "500"), test("o\\+", "o"), test("\\(ab\\)\\1", "abab"), test("a\\{2\\}", "aa"), test("a\\{2\\}", "a")]).toEqual([true, true, true, true, false]);
    expect([test("^-", "- data"), test("a^b", "a^b"), test("a$b", "a$b"), test("*a", "*a"), test("a.e", "abe")]).toEqual([true, true, true, true, true]);
  });

  it("reads extended syntax with -E", () => {
    const E = { extended: true };
    expect([test("POST|500", "500", E), test("(a|b)c", "bc", E), test("o+", "oo", E), test("a{,2}", "x", E), test("\\(", "(", E), test(")", "a)", E)]).toEqual([true, true, true, true, true, true]);
    expect([test("a{1", "a{1", E), test("a{x}", "a{x}", E)]).toEqual([true, true]);
  });

  it("matches classes, words, whole lines, fixed strings and either case", () => {
    expect([test("[[:digit:]]\\{3\\}", "HTTP 404"), test("\\<99\\>", "/99 "), test("\\<99\\>", "1990")]).toEqual([true, true, false]);
    expect([test("99", "products/99 x", { word: true }), test("99", "1990", { word: true }), test("abc", "abc", { line: true }), test("ab", "abc", { line: true })]).toEqual([true, false, true, false]);
    expect([test(".", "abc", { fixed: true }), test("error", "ERROR", { ignoreCase: true })]).toEqual([false, true]);
  });

  it("says what's wrong with a bad pattern in GNU's words", () => {
    expect(["[", "[a", "a\\{1", "a\\{x\\}", "\\", "x\\)", "\\(a", "[[:foo:]]"].map((p) => test(p, ""))).toEqual([
      "Invalid regular expression",
      "Unmatched [, [^, [:, [., or [=",
      "Unmatched \\{",
      "Invalid content of \\{\\}",
      "Trailing backslash",
      "Unmatched ) or \\)",
      "Unmatched ( or \\(",
      "Invalid character class name",
    ]);
    expect([test("(a", "", { extended: true }), test("a{2,1}", "", { extended: true })]).toEqual(["Unmatched ( or \\(", "Invalid content of \\{\\}"]);
  });
});
