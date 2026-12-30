// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { dsaGuidedCard, leetcodeUrl, practiceQuestions } from "@tintelix/content";
import { openStore } from "@tintelix/store";
import { vi } from "vitest";
import { toSessionCard } from "./data";
import { literal } from "./DsaBugCard";
import DsaGuidedCard, { STEP_NAMES } from "./DsaGuidedCard";
import { answerRight, arrange, click, shown, throughPattern } from "./guided.testutil";

const DAY = "2026-12-30";
const ids = practiceQuestions.filter((q) => q.type === "guided").map((q) => q.id);
const card = (id: string, onDone: (correct: boolean, answers: string[]) => void = () => {}) =>
  render(<DsaGuidedCard card={toSessionCard(`q:${id}`)!} store={openStore(new IDBFactory())} day={DAY} result={null} onDone={onDone} />);
const stepText = () => document.querySelector(".px-guided-step")?.textContent;

describe("a guided solve card", () => {
  it("names the six steps' seven checkpoints", () => {
    expect(STEP_NAMES).toEqual(["Restate", "Clarify", "Examples", "Brute force", "Pattern", "Code", "Test"]);
  });

  it("takes every guided solve through its seven checkpoints in order, right every time, and passes all seven answers", () => {
    for (const id of ids) {
      const c = dsaGuidedCard(id)!;
      const onDone = vi.fn();
      card(id, onDone);
      expect(screen.getByRole("heading", { name: `Guided solve: ${c.problem.title}` }), id).toBeTruthy();
      expect(document.querySelector(".px-q")!.textContent, id).toBe(c.prompt);
      expect(stepText(), id).toBe("Step 1 of 7: Restate");
      answerRight(c);
      expect(document.querySelector(".px-guided-end")!.textContent, id).toContain("7 of 7 right.");
      expect(screen.getByRole("link", { name: c.problem.title }).getAttribute("href"), id).toBe(leetcodeUrl(c.problem.slug));
      expect(onDone, id).toHaveBeenCalledTimes(1);
      const [correct, answers] = onDone.mock.calls[0]!;
      expect([correct, answers.length], id).toEqual([true, 7]);
      cleanup();
    }
  });

  it("moves through the steps one at a time, with the why after each", () => {
    const c = dsaGuidedCard("guided-two-pointers")!;
    card("guided-two-pointers");
    click(c.restate.options[1]!);
    expect(document.querySelector(".px-verdict b")!.textContent).toBe(`Not quite: ${c.restate.options[0]}`);
    expect(document.querySelector(".px-verdict")!.textContent).toContain(c.restate.why);
    // Answered once: the options are locked.
    expect((screen.getByRole("button", { name: c.restate.options[0]! }) as HTMLButtonElement).disabled).toBe(true);
    click("Next step");
    expect(stepText()).toBe("Step 2 of 7: Clarify");
  });

  it("checks Clarify only once two questions are picked", () => {
    const c = dsaGuidedCard("guided-two-pointers")!;
    card("guided-two-pointers");
    click(c.restate.options[0]!);
    click("Next step");
    const check = () => screen.getByRole("button", { name: "Check" }) as HTMLButtonElement;
    expect(check().disabled).toBe(true);
    click(c.clarify.options[0]!);
    expect(check().disabled).toBe(true);
    click(c.clarify.options[3]!);
    expect(check().disabled).toBe(false);
    click("Check");
    expect(document.querySelector(".px-verdict b")!.textContent).toBe("Not quite.");
    expect(document.querySelector(".px-verdict")!.textContent).toContain(c.clarify.options[1]!);
  });

  it("says what was missed at the end, and passes the card as wrong", () => {
    const c = dsaGuidedCard("guided-two-pointers")!;
    const onDone = vi.fn();
    card("guided-two-pointers", onDone);
    click(c.restate.options[2]!);
    click("Next step");
    click(c.clarify.options[2]!);
    click(c.clarify.options[3]!);
    click("Check");
    click("Next step");
    click(literal(c.edge.options[0], "ts"));
    click("Next step");
    click(c.brute.options[c.brute.answer]!);
    click("Next step");
    click(c.pattern.options[0]!);
    click("Next step");
    arrange([0, 1, 2, 3, 4]);
    click("Check");
    click("Next step");
    click(literal(c.test.options[0], "ts"));
    expect(document.querySelector(".px-guided-end")!.textContent).toContain("5 of 7 right: you missed Restate and Clarify.");
    expect(onDone.mock.calls[0]![0]).toBe(false);
    expect(onDone.mock.calls[0]![1]).toEqual(["2", "2,3", "0", "2", "0", "ts:0,1,2,3,4", "0"]);
  });

  it("shuffles the code block, and takes an order that works just as well", () => {
    for (const id of ids) {
      const c = dsaGuidedCard(id)!;
      card(id);
      throughPattern(c);
      expect(stepText(), id).toBe("Step 6 of 7: Code");
      const identity = c.code.ts.lines.slice(c.code.ts.from - 1, c.code.ts.to).map((_, i) => i);
      expect(shown(), id).not.toEqual(identity);
      cleanup();
    }
    // Recursion's memo check and base case can go either way round.
    card("guided-recursion");
    throughPattern(dsaGuidedCard("guided-recursion")!);
    arrange([0, 2, 1, 3, 4]);
    click("Check");
    expect(document.querySelector(".px-verdict b")!.textContent).toBe("Right: this order works too.");
  });

  it("plays the test's run from the start once answered, and says what it returns", () => {
    const c = dsaGuidedCard("guided-two-pointers")!;
    card("guided-two-pointers");
    answerRight(c);
    expect(document.querySelector(".px-guided-run .dsa-scene")!.getAttribute("data-frame")).toBe("0");
    fireEvent.click(screen.getByRole("button", { name: "To the end" }));
    expect(document.querySelector(".px-guided-run .px-run-end")!.textContent).toBe("It returns [2, 3].");
  });

  it("follows the language: Python's block and Python's values, and keeps the answer in the language it was given in", async () => {
    const c = dsaGuidedCard("guided-two-pointers")!;
    const onDone = vi.fn();
    card("guided-two-pointers", onDone);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Python" }));
    });
    expect(literal(c.edge.options[0], "py")).toBe("None");
    throughPattern(c, "py");
    expect([...document.querySelectorAll(".px-guided-block li code")].map((e) => e.textContent!.trim()).sort()).toEqual(["else:", "hi -= 1", "if total < target:", "lo += 1"]);
    arrange([0, 1, 2, 3]);
    click("Check");
    click("Next step");
    click(literal(c.test.options[0], "py"));
    expect(onDone.mock.calls[0]![1][5]).toBe("py:0,1,2,3");
    expect(onDone.mock.calls[0]![0]).toBe(true);
  });

  it("colours each verdict by its own checkpoint, not by how the whole card went", () => {
    const c = dsaGuidedCard("guided-two-pointers")!;
    card("guided-two-pointers");
    click(c.restate.options[1]!);
    expect(document.querySelector(".px-verdict")!.classList.contains("is-wrong")).toBe(true);
    click("Next step");
    for (const a of c.clarify.answer) click(c.clarify.options[a]!);
    click("Check");
    expect(document.querySelector(".px-verdict")!.classList.contains("is-right")).toBe(true);
  });

  it("keeps an answered code block in the language it was given in, whatever language is shown after", async () => {
    const c = dsaGuidedCard("guided-two-pointers")!;
    card("guided-two-pointers");
    throughPattern(c);
    arrange([0, 1, 2, 3, 4]);
    click("Check");
    // Two pointers' TypeScript block has five lines and its Python block four.
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Python" }));
    });
    expect(document.querySelector(".px-verdict b")!.textContent).toBe("Right.");
    expect([...document.querySelectorAll(".px-guided-block li code")].map((e) => e.textContent!.trim())).toEqual(["if (sum < target) {", "lo++;", "} else {", "hi--;", "}"]);
  });

  it("names the brute force it asks about", () => {
    const c = dsaGuidedCard("guided-two-pointers")!;
    card("guided-two-pointers");
    click(c.restate.options[0]!);
    click("Next step");
    for (const a of c.clarify.answer) click(c.clarify.options[a]!);
    click("Check");
    click("Next step");
    click(literal(c.edge.options[0], "ts"));
    click("Next step");
    expect(document.querySelector(".px-guided-approach")!.textContent).toBe("The brute force: Every pair");
  });

  it("says when the LeetCode problem is a related one rather than the same", () => {
    for (const [id, words] of [["guided-two-pointers", "Now solve it on LeetCode:"], ["guided-binary-search", "Now try a related problem on LeetCode:"]] as const) {
      card(id);
      answerRight(dsaGuidedCard(id)!);
      expect(document.querySelector(".px-guided-end")!.textContent, id).toContain(words);
      cleanup();
    }
  });

  it("names the step as a heading and the movable lines as a list, so a screen reader can jump to them", () => {
    const c = dsaGuidedCard("guided-two-pointers")!;
    card("guided-two-pointers");
    expect(screen.getByRole("heading", { name: "Step 1 of 7: Restate" })).toBeTruthy();
    throughPattern(c);
    expect(screen.getByRole("list", { name: "The marked lines, to put in order" }).querySelectorAll("li")).toHaveLength(5);
  });

  it("announces the summary straight after the last verdict, before the test's run", () => {
    card("guided-two-pointers");
    answerRight(dsaGuidedCard("guided-two-pointers")!);
    const summary = screen.getAllByRole("status").find((e) => e.textContent!.includes("of 7 right"))!;
    expect(summary.textContent).toContain("7 of 7 right.");
    expect(summary.compareDocumentPosition(document.querySelector(".px-guided-run")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("keeps the move buttons opaque on a phone, so a long line scrolling under them never shows through", () => {
    const css = readFileSync(join(__dirname, "practice.css"), "utf8");
    const rule = (sel: string) => css.slice(css.indexOf(`${sel} {`)).split("}")[0]!;
    expect(rule(".px-guided-moves")).not.toMatch(/background:\s*(inherit|transparent)/);
    expect(rule(".px-up:disabled, .px-down:disabled")).not.toMatch(/opacity/);
  });
});
