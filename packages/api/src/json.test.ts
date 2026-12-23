import { describe, expect, it } from "vitest";
import { readJson } from "./json";

const bad = (text: string) => {
  const r = readJson(text);
  if (r.ok) throw new Error("read, but shouldn't have");
  return r;
};

describe("readJson", () => {
  it("reads what JSON.parse reads", () => {
    for (const t of ['{"a": [1, {"b": null}], "c": true, "d": false}', '"\\"x\\" \\u00e9 \\n"', "-1.5e3", "[]", "{}", "  0  ", '{"a":{"b":{"c":[[]]}}}'])
      expect(readJson(t)).toEqual({ ok: true, value: JSON.parse(t) });
  });

  it("finds a missing closing quote where the next value starts", () => {
    expect(bad('{"name": "Asha Rao, "email": "a@b.c"}')).toEqual({ ok: false, line: 1, column: 22, message: "expected a comma or } but found e" });
  });

  it("names a trailing comma", () => {
    expect(bad('{"a": 1,}')).toMatchObject({ column: 9, message: "a trailing comma isn't allowed in JSON" });
    expect(bad("[1,]")).toMatchObject({ column: 4, message: "a trailing comma isn't allowed in JSON" });
  });

  it("names single quotes and bare property names", () => {
    expect(bad("{'a': 1}")).toMatchObject({ column: 2, message: "single quotes aren't JSON: use double quotes" });
    expect(bad('{"a": \'x\'}')).toMatchObject({ column: 7, message: "single quotes aren't JSON: use double quotes" });
    expect(bad("{a: 1}")).toMatchObject({ column: 2, message: 'property names need double quotes, like "name"' });
  });

  it("says literals are lowercase", () => {
    expect(bad('{"a": True}')).toMatchObject({ column: 7, message: "expected a value: true, false and null are written in lowercase" });
    expect(bad('{"a": undefined}')).toMatchObject({ column: 7, message: "expected a value" });
  });

  it("wants a value after a colon", () => {
    expect(bad('{"a": }')).toMatchObject({ column: 7, message: "expected a value" });
  });

  it("knows a JSON number from a near miss", () => {
    for (const t of ['{"a": 01}', '{"a": .5}', '{"a": +1}', '{"a": -x}', '{"a": 1.}']) expect(bad(t).message, t).toBe("this isn't a JSON number");
  });

  it("keeps strings on one line", () => {
    expect(bad('"line\nbreak"').message).toBe("a string can't run onto the next line: write \\n for a line break");
  });

  it("names escapes it doesn't know", () => {
    expect(bad('"\\x"').message).toBe('\\x isn\'t an escape JSON knows: use \\", \\\\, \\n, \\t or \\u and four hex digits');
    expect(bad('"\\u12g4"').message).toBe("\\u needs four hex digits, like \\u00e9");
  });

  it("wants nothing after the value", () => {
    expect(bad('{"a": 1} x')).toMatchObject({ column: 10, message: "unexpected text after the JSON value" });
  });

  it("says what's missing at the end", () => {
    expect(bad('{"a": 1')).toEqual({ ok: false, line: 1, column: 8, message: "the body ends too soon: a } is missing" });
    expect(bad("[1, 2")).toMatchObject({ message: "the body ends too soon: a ] is missing" });
    expect(bad('{"a": "x')).toMatchObject({ message: 'the body ends too soon: a closing " is missing' });
    expect(bad('{"a":')).toMatchObject({ message: "the body ends too soon: a value is missing" });
    expect(bad("")).toEqual({ ok: false, line: 1, column: 1, message: "the body ends too soon: a value is missing" });
  });

  it("counts lines and columns through the whole text", () => {
    expect(bad('{\n  "a": 1,\n  "b": }')).toMatchObject({ line: 3, column: 8, message: "expected a value" });
    expect(bad('{\r\n  "a" 1\r\n}')).toMatchObject({ line: 2, column: 7, message: "expected a colon after the property name" });
  });
});
