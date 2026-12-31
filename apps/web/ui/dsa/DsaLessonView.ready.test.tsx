// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { render, waitFor } from "@testing-library/react";
import { DsaLessonView } from "./DsaLessonView";
import { dsaCode, getDsaLesson } from "@tintelix/content";

/** Whether the scene was ready each time it drew a frame. */
const drawnWhen: (string | undefined)[] = [];

vi.mock("@tintelix/stage", async (actual) => {
  const stage = await actual<typeof import("@tintelix/stage")>();
  return {
    ...stage,
    createStructureScene: (el: HTMLElement) => {
      const scene = stage.createStructureScene(el);
      return {
        ...scene,
        render: (...args: Parameters<typeof scene.render>) => {
          drawnWhen.push(el.dataset.ready);
          return scene.render(...args);
        },
      };
    },
  };
});

describe("DsaLessonView before saved progress loads", () => {
  it("draws no frame until it knows which step to open, so step 1 never flashes", async () => {
    const { container } = render(<DsaLessonView lesson={getDsaLesson("hashing")!} code={dsaCode["hashing"]!} />);
    await waitFor(() => expect(container.querySelector<HTMLElement>(".dsa-scene")!.dataset.ready).toBe("true"));
    await waitFor(() => expect(drawnWhen.length).toBeGreaterThan(0));
    expect(drawnWhen.every((r) => r === "true")).toBe(true);
  });
});
