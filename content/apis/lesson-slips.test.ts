import { apiLessons } from "../index";

const body = (lesson: string, step: string) => apiLessons.find((l) => l.id === lesson)!.walk.find((s) => s.id === step)!.body;

// Slips found by PR 6's content check, read in the rendered walkthroughs.
describe("APIs lesson text", () => {
  it("webhooks: points to the Idempotency lesson by name, not as the lesson before", () => {
    const fast = body("api-webhooks", "fast-2xx");
    expect(fast).toContain("the Idempotency-Key in the Idempotency lesson");
    expect(fast).not.toContain("in the lesson before");
  });

  it("idempotency: says this 409 is worth resending unchanged, unlike most 4xx", () => {
    expect(body("api-idempotency", "which-methods")).toContain("unlike most 4xx, this one is worth sending again unchanged, after a short wait");
  });
});
