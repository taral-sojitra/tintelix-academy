// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { dsaCode, dsaLessons, learnCards } from "@tintelix/content";
import { parseListing, stepSlice, trace } from "@tintelix/dsa";
import { openStore } from "@tintelix/store";
import { vi } from "vitest";
import { toSessionCard } from "./data";
import DsaFrameCard from "./DsaFrameCard";

/** The frames a DSA prediction's lesson step plays, and the one it pauses on. */
function lessonPause(id: string) {
  const [lessonId, stepId] = id.split("/");
  const lesson = dsaLessons.find((l) => l.id === lessonId)!;
  const step = lesson.steps.find((s) => s.id === stepId)!;
  const run = lesson.runs[step.run ?? Object.keys(lesson.runs)[0]!]!;
  const preset = lesson.presets.find((p) => p.id === step.preset) ?? lesson.presets[0]!;
  const frames = trace(dsaCode[lesson.slug]!.algos[run.algo]!, preset.input).frames;
  const slice = stepSlice(frames, step);
  if ("error" in slice || slice.predictAt === null) throw new Error(`${id}: ${"error" in slice ? slice.error : "no pause"}`);
  return { frames, at: slice.predictAt, step, listing: parseListing(dsaCode[lesson.slug]!.listings[run.listing]!.ts, "ts") };
}
const scene = () => document.querySelector<HTMLElement>(".dsa-scene")!;
const store = () => openStore(new IDBFactory());
const ID = "dsa-two-pointers/inward";
const DAY = "2026-12-30";

describe("a DSA prediction card", () => {
  it("pauses on the frame its lesson step pauses on, for every DSA prediction", () => {
    const ids = learnCards.filter((id) => id.startsWith("dsa-"));
    expect(ids.length).toBe(37);
    for (const id of ids) {
      const { frames, at } = lessonPause(id);
      render(<DsaFrameCard card={toSessionCard(`learn:${id}`)!} store={store()} day={DAY} result={null} onAnswer={() => {}} />);
      expect([scene().dataset.frame, scene().dataset.site], id).toEqual([String(at), frames[at]!.site]);
      expect(document.querySelector(".dsa-note")?.textContent, id).toBe(frames[at]!.note);
      cleanup();
    }
  }, 60_000);

  it("covers the code until answered, and Show the code reveals it without answering", () => {
    const onAnswer = vi.fn();
    render(<DsaFrameCard card={toSessionCard(`learn:${ID}`)!} store={store()} day={DAY} result={null} onAnswer={onAnswer} />);
    expect(screen.getByText("Answer first: the code can give it away.")).toBeTruthy();
    expect(document.querySelector(".dsa-code.covered")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show the code" }));
    expect(document.querySelector(".dsa-code.covered")).toBeNull();
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it("asks its question with the lesson's options, and passes the option picked", () => {
    const onAnswer = vi.fn();
    render(<DsaFrameCard card={toSessionCard(`learn:${ID}`)!} store={store()} day={DAY} result={null} onAnswer={onAnswer} />);
    expect(screen.getByText("Predict the next move")).toBeTruthy();
    expect(screen.getByText("1 + 11 = 12 is too big for 10. Which pointer moves?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "lo, right to 3" }));
    expect(onAnswer).toHaveBeenCalledWith(1);
  });

  it("plays the next move once answered: its note, its line lit, the code uncovered", () => {
    const { frames, at, listing } = lessonPause(ID);
    render(<DsaFrameCard card={toSessionCard(`learn:${ID}`)!} store={store()} day={DAY} result={{ correct: true, answer: 0 }} onAnswer={() => {}} />);
    expect(scene().dataset.frame).toBe(String(at + 1));
    expect(document.querySelector(".dsa-note")?.textContent).toBe(frames[at + 1]!.note);
    expect(document.querySelector(".dsa-code.covered")).toBeNull();
    expect([...document.querySelectorAll<HTMLElement>(".dsa-code li.lit")].map((li) => Number(li.dataset.n))).toEqual(listing.sites[frames[at + 1]!.site]);
  });

  it("names the right option in the verdict", () => {
    render(<DsaFrameCard card={toSessionCard(`learn:${ID}`)!} store={store()} day={DAY} result={{ correct: false, answer: 1 }} onAnswer={() => {}} />);
    expect(screen.getByText("Not quite: it's hi, left to 8.")).toBeTruthy();
    cleanup();
    render(<DsaFrameCard card={toSessionCard(`learn:${ID}`)!} store={store()} day={DAY} result={{ correct: true, answer: 0 }} onAnswer={() => {}} />);
    expect(screen.getByText("Right: hi, left to 8.")).toBeTruthy();
  });

  it("shuffles its options by card and day, so the answer isn't always first, and passes the option's own index", () => {
    const ids = learnCards.filter((id) => id.startsWith("dsa-"));
    let first = 0;
    for (const id of ids) {
      const c = toSessionCard(`learn:${id}`)!;
      const right = c.content.kind === "dsa" ? c.content.dsa.options[c.content.dsa.answer] : "";
      render(<DsaFrameCard card={c} store={store()} day={DAY} result={null} onAnswer={() => {}} />);
      if (document.querySelector(".px-dsa-q .px-opts button")?.textContent === right) first++;
      cleanup();
    }
    // Every DSA prediction lists its answer first; shown in the lesson's order, the top button would always be right.
    expect(first).toBeLessThanOrEqual(ids.length / 2);
    const onAnswer = vi.fn();
    render(<DsaFrameCard card={toSessionCard(`learn:${ID}`)!} store={store()} day={DAY} result={null} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole("button", { name: "Both" }));
    expect(onAnswer).toHaveBeenCalledWith(2);
  });

  it("names the run only once answered, since a run's name can name the tool the question asks for", () => {
    const { rerender } = render(<DsaFrameCard card={toSessionCard(`learn:${ID}`)!} store={store()} day={DAY} result={null} onAnswer={() => {}} />);
    expect(document.querySelector(".px-dsa-run")?.textContent).toBe("On 1, 3, 4, 6, 8, 11 → 10");
    rerender(<DsaFrameCard card={toSessionCard(`learn:${ID}`)!} store={store()} day={DAY} result={{ correct: true, answer: 0 }} onAnswer={() => {}} />);
    expect(document.querySelector(".px-dsa-run")?.textContent).toBe("Two pointers on 1, 3, 4, 6, 8, 11 → 10");
  });

  it("says the next move beside the verdict, where a phone's screen is once the learner has answered", () => {
    const { frames, at } = lessonPause(ID);
    render(<DsaFrameCard card={toSessionCard(`learn:${ID}`)!} store={store()} day={DAY} result={{ correct: false, answer: 1 }} onAnswer={() => {}} />);
    expect(document.querySelector(".px-verdict")?.textContent).toContain(frames[at + 1]!.note);
  });

  it("falls back to TypeScript when the kept language isn't one it has, reading the session's store", async () => {
    const store = openStore(new IDBFactory());
    await store.setPref("dsa.lang", "rust");
    render(<DsaFrameCard card={toSessionCard(`learn:${ID}`)!} store={store} day={DAY} result={{ correct: true, answer: 0 }} onAnswer={() => {}} />);
    await act(async () => {});
    expect(screen.getByRole("button", { name: "TypeScript" }).getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector(".dsa-code li code")!.textContent).toContain("export function twoSum");
    cleanup();
    await store.setPref("dsa.lang", "py");
    render(<DsaFrameCard card={toSessionCard(`learn:${ID}`)!} store={store} day={DAY} result={{ correct: true, answer: 0 }} onAnswer={() => {}} />);
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Python" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("pauses BST search and backtracking on notes that don't give their answer away", () => {
    expect(lessonPause("dsa-binary-search-trees/search").frames[lessonPause("dsa-binary-search-trees/search").at]!.note).not.toMatch(/\b(right|left)\b/);
    expect(lessonPause("dsa-backtracking/backtrack").frames[lessonPause("dsa-backtracking/backtrack").at]!.note).not.toMatch(/\bback\b|\bup\b/);
  });

  it("tells BST search's moves on arrival without repeating the node", () => {
    const { frames } = lessonPause("dsa-binary-search-trees/search");
    expect(frames.filter((f) => f.site === "step").map((f) => f.note)).toEqual(["13 is bigger than 8", "Right to 12: 13 is bigger than 12", "Right to 14: 13 is smaller than 14", "Left to 13: found it"]);
  });
});
