// @vitest-environment jsdom
import { dropStepLink, linkedStepIndex } from "./step-link";

describe("a ?step= link", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("names the step to open by id", () => {
    window.history.replaceState(null, "", "/system-design/caching?step=fix");
    expect(linkedStepIndex(["drowning", "cache", "fix", "recap"])).toBe(2);
  });

  it("is ignored when it names no step, or there is none", () => {
    window.history.replaceState(null, "", "/system-design/caching?step=gone");
    expect(linkedStepIndex(["drowning", "fix"])).toBeNull();
    window.history.replaceState(null, "", "/system-design/caching");
    expect(linkedStepIndex(["drowning", "fix"])).toBeNull();
  });

  it("leaves the address once its step is open, keeping the rest", () => {
    window.history.replaceState(null, "", "/system-design/caching?step=fix&x=1#top");
    dropStepLink();
    expect(window.location.pathname + window.location.search + window.location.hash).toBe("/system-design/caching?x=1#top");
  });
});
