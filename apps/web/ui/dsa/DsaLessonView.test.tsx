// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DsaLessonView } from "./DsaLessonView";
import { dsaCode, getDsaLesson } from "@tintelix/content";

const scene = (c: HTMLElement) => c.querySelector<HTMLElement>(".dsa-scene")!;
const track = (c: HTMLElement, i: number) => c.querySelectorAll<HTMLButtonElement>(".track .st")[i]!;

describe("DsaLessonView", () => {
  it("plays a new step from its start when chosen mid-run, even if the old frame is past the new step's prediction", async () => {
    const { container } = render(<DsaLessonView lesson={getDsaLesson("hashing")!} code={dsaCode["hashing"]!} />);
    await waitFor(() => expect(scene(container).dataset.ready).toBe("true"));
    // Playback runs on real timers, and the full suite runs in parallel: play at 2× (350 ms a move) and wait generously.
    fireEvent.click(screen.getByRole("button", { name: "Playback speed 1×" }));
    fireEvent.click(screen.getByRole("button", { name: "Playback speed 1.5×" }));
    fireEvent.click(track(container, 2));
    await waitFor(() => expect(container.querySelector(".dsa-predict.ask")).not.toBeNull(), { timeout: 30000 });
    fireEvent.click(screen.getByRole("button", { name: "Bucket 1, with 8" }));
    // Still playing, and already past frame 6, where the next step's prediction sits.
    await waitFor(() => expect(Number(scene(container).dataset.frame)).toBeGreaterThanOrEqual(6), { timeout: 30000 });
    act(() => fireEvent.click(track(container, 3)));
    await waitFor(() => expect(container.querySelector(".dsa-predict.ask")).not.toBeNull(), { timeout: 30000 });
    expect(scene(container).dataset.frame).toBe("6");
  }, 120000);
});

describe("DsaLessonView input form", () => {
  const fields = (c: HTMLElement) => [...c.querySelectorAll<HTMLInputElement>(".dsa-form input")].map((i) => i.name);
  it("shows only the fields the step's run takes, and runs a custom value with the rest from the preset", async () => {
    const { container } = render(<DsaLessonView lesson={getDsaLesson("stacks-queues")!} code={dsaCode["stacks-queues"]!} />);
    await waitFor(() => expect(scene(container).dataset.ready).toBe("true"));
    fireEvent.click(track(container, 2));
    expect(fields(container)).toEqual(["s"]);
    fireEvent.click(track(container, 7));
    expect(fields(container)).toEqual(["temps"]);
    fireEvent.change(container.querySelector<HTMLInputElement>(".dsa-form input[name='temps']")!, { target: { value: "30, 60, 90" } });
    fireEvent.submit(container.querySelector(".dsa-form")!);
    await waitFor(() => expect([...container.querySelectorAll(".ts-array[data-id='wait'] .ts-cell b")].map((b) => b.textContent)).toEqual(["1", "1", "0"]), { timeout: 20000 });
  }, 60000);
});

describe("DsaLessonView links to a step", () => {
  afterEach(() => {
    window.location.hash = "";
  });
  it("opens at the step the address names, like #spot, instead of the saved one", async () => {
    window.location.hash = "#spot";
    const { container } = render(<DsaLessonView lesson={getDsaLesson("hashing")!} code={dsaCode["hashing"]!} />);
    await waitFor(() => expect(scene(container).dataset.ready).toBe("true"));
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("When to reach for a map");
  });

  it("drops the step from the address once it's open, so a reload goes back to the saved step", async () => {
    window.location.hash = "#spot";
    const { container } = render(<DsaLessonView lesson={getDsaLesson("hashing")!} code={dsaCode["hashing"]!} />);
    await waitFor(() => expect(scene(container).dataset.ready).toBe("true"));
    expect(window.location.hash).toBe("");
  });
});

describe("DsaLessonView frame note", () => {
  it("stays quiet for screen readers while playing, and speaks when paused", async () => {
    const { container } = render(<DsaLessonView lesson={getDsaLesson("hashing")!} code={dsaCode["hashing"]!} />);
    await waitFor(() => expect(scene(container).dataset.ready).toBe("true"));
    const note = container.querySelector(".dsa-note")!;
    screen.getByRole("button", { name: "Pause" });
    expect(note.getAttribute("aria-live")).toBe("off");
    // "," steps back one move and always pauses; a click on Pause could land just as the step ends and replay it.
    fireEvent.keyDown(window, { key: "," });
    expect(note.getAttribute("aria-live")).toBe("polite");
  });

  it("leaves the arrow keys to the code listing when it has focus, so wide code can scroll", async () => {
    const { container } = render(<DsaLessonView lesson={getDsaLesson("hashing")!} code={dsaCode["hashing"]!} />);
    const heading = () => container.querySelector(".narr h2")!.textContent;
    await waitFor(() => expect(container.querySelector(".dsa-code-body")).toBeTruthy());
    const before = heading();
    const code = screen.getByRole("region", { name: "Code listing" });
    code.focus();
    fireEvent.keyDown(code, { key: "ArrowRight" });
    expect(heading()).toBe(before);
  });
});
