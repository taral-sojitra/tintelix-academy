// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { dsaBugCard, dsaCode, dsaLessons, practiceQuestions } from "@tintelix/content";
import { parseListing, trace } from "@tintelix/dsa";
import { openStore } from "@tintelix/store";
import { vi } from "vitest";
import { toSessionCard } from "./data";
import DsaBugCard, { literal } from "./DsaBugCard";

const ids = practiceQuestions.filter((q) => q.type === "bug").map((q) => q.id);
/** The buggy run and the right answer, as the card traces them. */
function runs(id: string) {
  const c = dsaBugCard(id)!;
  const lesson = dsaLessons.find((l) => l.id === c.lessonId)!;
  const buggy = trace(c.algo, structuredClone(c.input));
  const expected = trace(dsaCode[c.slug]!.algos[lesson.runs[c.run]!.algo]!, structuredClone(c.input)).result;
  return { c, buggy, expected, firstBad: buggy.frames.findIndex((f) => f.site === "bad") };
}
const scene = () => document.querySelector<HTMLElement>(".dsa-scene")!;
const card = (id: string, result: { correct: boolean; answer: string } | null = null, onAnswer = () => {}) =>
  render(<DsaBugCard card={toSessionCard(`q:${id}`)!} store={openStore(new IDBFactory())} result={result} onAnswer={onAnswer} />);

describe("a Find the bug card", () => {
  it("writes values the way each language does", () => {
    expect([literal(null, "ts"), literal(null, "py"), literal(true, "ts"), literal(false, "py")]).toEqual(["null", "None", "true", "False"]);
    expect([literal([2, 2], "ts"), literal([[1, 3], [8, 9]], "py"), literal(["car", "cart"], "ts"), literal(["car"], "py")]).toEqual(["[2, 2]", "[[1, 3], [8, 9]]", '["car", "cart"]', "['car']"]);
    expect([literal({ groups: 4, loops: [] }, "ts"), literal({ groups: 4, loops: [] }, "py"), literal(-1, "py")]).toEqual(["{ groups: 4, loops: [] }", "{'groups': 4, 'loops': []}", "-1"]);
  });

  it("shows what the code should do, the failing input and its right answer, and a button for every line, for every bug", () => {
    for (const id of ids) {
      const { c, expected } = runs(id);
      card(id);
      expect(screen.getByRole("heading", { name: "Find the bug" }), id).toBeTruthy();
      expect(document.querySelector(".px-q")!.textContent, id).toBe(c.prompt);
      expect(document.querySelector(".px-dsa-run")!.textContent, id).toBe(`On ${c.label} it should return ${literal(expected, "ts")}.`);
      const lines = parseListing(c.listings.ts, "ts").lines;
      expect(document.querySelectorAll(".px-bug-pick button.px-line").length, id).toBe(lines.filter((l) => l.trim()).length);
      // Nothing on the card points at the line before it's tapped.
      expect(document.querySelector(".px-bug-pick")!.textContent, id).not.toContain("@bad");
      cleanup();
    }
  });

  it("passes the tapped line as <lang>:<line>", () => {
    const onAnswer = vi.fn();
    card("bug-two-pointers", null, onAnswer);
    fireEvent.click(screen.getByRole("button", { name: "Line 4: while (lo <= hi) {" }));
    fireEvent.click(screen.getByRole("button", { name: "Line 2: let lo = 0;" }));
    expect(onAnswer.mock.calls).toEqual([["ts:4"], ["ts:2"]]);
  });

  it("says the line, the picked line, the fix and why once answered", () => {
    const { c } = runs("bug-two-pointers");
    card("bug-two-pointers", { correct: false, answer: "ts:2" });
    const verdict = document.querySelector(".px-verdict")!;
    expect(verdict.querySelector("b")!.textContent).toBe("Not quite: it's line 4.");
    expect(verdict.textContent).toContain("You picked line 2: let lo = 0;");
    expect(verdict.querySelector("del")!.textContent).toBe("while (lo <= hi) {");
    expect(verdict.querySelector("ins")!.textContent).toBe("while (lo < hi) {");
    expect(verdict.textContent).toContain(c.why);
    cleanup();
    card("bug-two-pointers", { correct: true, answer: "ts:4" });
    expect(document.querySelector(".px-verdict b")!.textContent).toBe("Right: line 4.");
    expect(document.querySelector(".px-verdict")!.textContent).not.toContain("You picked");
  });

  it("plays the buggy run from its first move on the changed line, with Back, Next and To the end, for every bug", () => {
    for (const id of ids) {
      const { c, buggy, expected, firstBad } = runs(id);
      card(id, { correct: true, answer: `ts:${c.lines.ts.bad}` });
      expect(scene().dataset.frame, id).toBe(String(firstBad));
      expect(document.querySelector(".px-bug-run .dsa-note")!.textContent, id).toBe(buggy.frames[firstBad]!.note);
      expect([...document.querySelectorAll(".dsa-code li.lit")].map((l) => (l as HTMLElement).dataset.n), id).toEqual([String(c.lines.ts.bad)]);
      fireEvent.click(screen.getByRole("button", { name: "Back a move" }));
      expect(scene().dataset.frame, id).toBe(String(Math.max(0, firstBad - 1)));
      fireEvent.click(screen.getByRole("button", { name: "Next move" }));
      fireEvent.click(screen.getByRole("button", { name: "Next move" }));
      expect(scene().dataset.frame, id).toBe(String(Math.min(firstBad + 1, buggy.frames.length - 1)));
      // The end says what came of it only on the last move.
      if (firstBad + 1 < buggy.frames.length - 1) expect(document.querySelector(".px-bug-end"), id).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "To the end" }));
      expect(scene().dataset.frame, id).toBe(String(buggy.frames.length - 1));
      expect((screen.getByRole("button", { name: "Next move" }) as HTMLButtonElement).disabled, id).toBe(true);
      expect(document.querySelector(".px-bug-end")!.textContent, id).toBe(
        buggy.stopped ? "Stopped after 400 moves: this would never finish." : `It returns ${literal(buggy.result, "ts")}; the right answer is ${literal(expected, "ts")}.`,
      );
      cleanup();
    }
  });

  it("stops the endless binary search at 400 moves and says so", () => {
    expect(runs("bug-binary-search").buggy.stopped).toBe("limit");
    card("bug-binary-search", { correct: true, answer: "ts:10" });
    fireEvent.click(screen.getByRole("button", { name: "To the end" }));
    expect(document.querySelector(".px-bug-end")!.textContent).toBe("Stopped after 400 moves: this would never finish.");
  });

  it("follows the language: Python's line in the verdict, Python's code and Python's values", async () => {
    card("bug-two-pointers", { correct: false, answer: "ts:2" });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Python" }));
    });
    expect(document.querySelector(".px-verdict b")!.textContent).toBe("Not quite: it's line 3.");
    expect(document.querySelector(".px-verdict del")!.textContent).toBe("while lo <= hi:");
    expect(document.querySelector(".px-dsa-run")!.textContent).toBe("On 1, 3, 4, 6 → 8 it should return None.");
    fireEvent.click(screen.getByRole("button", { name: "To the end" }));
    expect(document.querySelector(".px-bug-end")!.textContent).toBe("It returns [2, 2]; the right answer is None.");
  });

  it("taps lines in Python as py:<line>", async () => {
    const onAnswer = vi.fn();
    card("bug-two-pointers", null, onAnswer);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Python" }));
    });
    fireEvent.click(screen.getByRole("button", { name: "Line 3: while lo <= hi:" }));
    expect(onAnswer).toHaveBeenCalledWith("py:3");
  });

  it("numbers the picked line, since two lines can read the same, and names its language once switched", async () => {
    // Strings' changed code has two identical lines: 5 counts up, as it should, and 8 is the bug.
    card("bug-strings", { correct: false, answer: "ts:5" });
    expect(document.querySelector(".px-verdict")!.textContent).toContain("You picked line 5: counts.set(ch, (counts.get(ch) ?? 0) + 1);");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Python" }));
    });
    expect(document.querySelector(".px-verdict")!.textContent).toContain("You picked line 5 in TypeScript: counts.set(ch, (counts.get(ch) ?? 0) + 1);");
  });
});
