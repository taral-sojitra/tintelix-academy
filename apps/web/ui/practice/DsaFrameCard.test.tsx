// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { dsaCode, dsaLessons, learnCards } from "@tintelix/content";
import { parseListing, stepSlice, trace } from "@tintelix/dsa";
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
const ID = "dsa-two-pointers/inward";

describe("a DSA prediction card", () => {
  it("pauses on the frame its lesson step pauses on, for every DSA prediction", () => {
    const ids = learnCards.filter((id) => id.startsWith("dsa-"));
    expect(ids.length).toBe(41);
    for (const id of ids) {
      const { frames, at } = lessonPause(id);
      render(<DsaFrameCard card={toSessionCard(`learn:${id}`)!} result={null} onAnswer={() => {}} />);
      expect([scene().dataset.frame, scene().dataset.site], id).toEqual([String(at), frames[at]!.site]);
      expect(document.querySelector(".dsa-note")?.textContent, id).toBe(frames[at]!.note);
      cleanup();
    }
  }, 60_000);

  it("covers the code until answered, and Show the code reveals it without answering", () => {
    const onAnswer = vi.fn();
    render(<DsaFrameCard card={toSessionCard(`learn:${ID}`)!} result={null} onAnswer={onAnswer} />);
    expect(screen.getByText("Answer first: the code can give it away.")).toBeTruthy();
    expect(document.querySelector(".dsa-code.covered")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show the code" }));
    expect(document.querySelector(".dsa-code.covered")).toBeNull();
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it("asks its question with the lesson's options, and passes the option picked", () => {
    const onAnswer = vi.fn();
    render(<DsaFrameCard card={toSessionCard(`learn:${ID}`)!} result={null} onAnswer={onAnswer} />);
    expect(screen.getByText("Predict the next move")).toBeTruthy();
    expect(screen.getByText("1 + 11 = 12 is too big for 10. Which pointer moves?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "lo, right to 3" }));
    expect(onAnswer).toHaveBeenCalledWith(1);
  });

  it("plays the next move once answered: its note, its line lit, the code uncovered", () => {
    const { frames, at, listing } = lessonPause(ID);
    render(<DsaFrameCard card={toSessionCard(`learn:${ID}`)!} result={{ correct: true, answer: 0 }} onAnswer={() => {}} />);
    expect(scene().dataset.frame).toBe(String(at + 1));
    expect(document.querySelector(".dsa-note")?.textContent).toBe(frames[at + 1]!.note);
    expect(document.querySelector(".dsa-code.covered")).toBeNull();
    expect([...document.querySelectorAll<HTMLElement>(".dsa-code li.lit")].map((li) => Number(li.dataset.n))).toEqual(listing.sites[frames[at + 1]!.site]);
  });

  it("names the right option in the verdict", () => {
    render(<DsaFrameCard card={toSessionCard(`learn:${ID}`)!} result={{ correct: false, answer: 1 }} onAnswer={() => {}} />);
    expect(screen.getByText("Not quite: it's hi, left to 8.")).toBeTruthy();
    cleanup();
    render(<DsaFrameCard card={toSessionCard(`learn:${ID}`)!} result={{ correct: true, answer: 0 }} onAnswer={() => {}} />);
    expect(screen.getByText("Right: hi, left to 8.")).toBeTruthy();
  });
});
