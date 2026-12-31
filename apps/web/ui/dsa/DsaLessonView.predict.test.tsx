// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DsaLessonView } from "./DsaLessonView";
import { getStore } from "../store";
import { dsaCode, getDsaLesson } from "@tintelix/content";

const scene = (c: HTMLElement) => c.querySelector<HTMLElement>(".dsa-scene")!;
const track = (c: HTMLElement, i: number) => c.querySelectorAll<HTMLButtonElement>(".track .st")[i]!;

describe("DsaLessonView prediction", () => {
  it("plays on after an answer given the moment the question appears", async () => {
    const { container } = render(<DsaLessonView lesson={getDsaLesson("hashing")!} code={dsaCode["hashing"]!} />);
    await waitFor(() => expect(scene(container).dataset.ready).toBe("true"));
    // The speed button steps 1×, 1.5×, 2×.
    fireEvent.click(screen.getByRole("button", { name: "Playback speed 1×" }));
    fireEvent.click(screen.getByRole("button", { name: "Playback speed 1.5×" }));
    // Answer as soon as the question is on the page, before the page has finished settling after drawing it.
    const answered = new Promise<void>((resolve) => {
      const watch = new MutationObserver(() => {
        const option = screen.queryByRole<HTMLButtonElement>("button", { name: "Bucket 1, with 8" });
        if (!option || option.disabled) return;
        watch.disconnect();
        fireEvent.click(option);
        resolve();
      });
      watch.observe(container, { subtree: true, childList: true, attributes: true });
    });
    fireEvent.click(track(container, 2));
    await answered;
    // The question sits at frame 2 of 0 to 9: answered, it plays on through the step.
    await waitFor(() => expect(Number(scene(container).dataset.frame)).toBeGreaterThanOrEqual(5), { timeout: 15000 });
  }, 30000);
  it("plays again from the start when Replay is pressed the moment the last move appears", async () => {
    const { container } = render(<DsaLessonView lesson={getDsaLesson("hashing")!} code={dsaCode["hashing"]!} />);
    await waitFor(() => expect(scene(container).dataset.ready).toBe("true"));
    // The speed button steps 1×, 1.5×, 2×.
    fireEvent.click(screen.getByRole("button", { name: "Playback speed 1×" }));
    fireEvent.click(screen.getByRole("button", { name: "Playback speed 1.5×" }));
    // Press the play button as soon as the step's last move, 12 of 12, is on the page, before the page has settled.
    const pressed = new Promise<void>((resolve) => {
      const watch = new MutationObserver(() => {
        if (scene(container).dataset.frame !== "11") return;
        watch.disconnect();
        fireEvent.click(container.querySelector<HTMLButtonElement>(".ctrl[title='Play or pause (Space)']")!);
        resolve();
      });
      watch.observe(container, { subtree: true, childList: true, attributes: true });
    });
    fireEvent.click(track(container, 1));
    await pressed;
    // Back at move 1 and playing again, not left paused there.
    await waitFor(() => expect(Number(scene(container).dataset.frame)).toBeGreaterThanOrEqual(3), { timeout: 15000 });
  }, 30000);

  it("keeps a picked prediction as a Practice attempt and makes its card", async () => {
    // Two pointers' "inward" step (the third) asks which pointer moves; nothing else in this file answers it.
    const { container } = render(<DsaLessonView lesson={getDsaLesson("two-pointers")!} code={dsaCode["two-pointers"]!} />);
    await waitFor(() => expect(scene(container).dataset.ready).toBe("true"));
    fireEvent.click(track(container, 2));
    const option = await screen.findByRole("button", { name: "hi, left to 8" }, { timeout: 15000 });
    await waitFor(() => expect((option as HTMLButtonElement).disabled).toBe(false), { timeout: 15000 });
    fireEvent.click(option);
    await waitFor(async () => expect(await getStore().getCard("learn:dsa-two-pointers/inward")).toMatchObject({ lessonId: "dsa-two-pointers", level: 1 }));
    expect((await getStore().allAttempts()).filter((a) => a.questionId === "learn:dsa-two-pointers/inward").map((a) => [a.source, a.answer, a.correct])).toEqual([["predict", 0, true]]);
  }, 30000);
});
