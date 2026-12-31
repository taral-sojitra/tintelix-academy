// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { partnerBreaker, SLOTS } from "@tintelix/content/lab";
import { FREE_START, FREE_TRAFFIC, loadFree, stashFree, writeFree, freeKey } from "./free";

function fakeStore(saved: unknown) {
  const prefs = new Map<string, unknown>(saved === undefined ? [] : [[freeKey, saved]]);
  return {
    prefs,
    store: { getPref: async (k: string, d: unknown) => (prefs.has(k) ? prefs.get(k) : d), setPref: async (k: string, v: unknown) => void prefs.set(k, v) } as unknown as Parameters<typeof loadFree>[0],
  };
}

describe("the free-build save", () => {
  afterEach(() => localStorage.clear());

  it("loads nothing when nothing was saved, or nothing usable", async () => {
    expect(await loadFree(fakeStore(undefined).store)).toBeNull();
    expect(await loadFree(fakeStore({ design: { parts: [], links: [] }, traffic: FREE_TRAFFIC }).store)).toBeNull();
    expect(await loadFree(fakeStore({ design: FREE_START, traffic: { reads: "lots" } }).store)).toBeNull();
    expect(await loadFree(fakeStore("nonsense").store)).toBeNull();
  });

  it("loads a save repaired to the free rules", async () => {
    // The partner without partner traffic goes, with its link and the breaker.
    const s = await loadFree(fakeStore({ design: partnerBreaker.reference, traffic: { reads: 2500.4, writes: 500, hitRate: 0 } }).store);
    expect(s!.design.parts.some((p) => p.kind === "partner")).toBe(false);
    expect(s!.design.links.some((l) => l.to === "partner")).toBe(false);
    expect(s!.traffic).toEqual({ reads: 2500, writes: 500, hitRate: 0 });
    // With partner traffic the partner stays, and comes back if it was missing.
    const t = await loadFree(fakeStore({ design: FREE_START, traffic: { ...FREE_TRAFFIC, partner: { slowMs: 2000 } } }).store);
    expect(t!.design.parts.find((p) => p.kind === "partner")).toEqual({ id: "partner", kind: "partner", machines: 0, ...SLOTS.partner });
    expect(await loadFree(fakeStore({ design: FREE_START, traffic: FREE_TRAFFIC }).store)).toEqual({ design: FREE_START, traffic: FREE_TRAFFIC });
  });

  it("prefers the stash and writes it back", async () => {
    const { store, prefs } = fakeStore({ design: FREE_START, traffic: FREE_TRAFFIC });
    const newer = { design: FREE_START, traffic: { ...FREE_TRAFFIC, reads: 5000 } };
    stashFree(newer);
    expect(await loadFree(store)).toEqual(newer);
    expect(prefs.get(freeKey)).toEqual(newer);
    expect(localStorage.length).toBe(0);
    await writeFree(store, { design: FREE_START, traffic: FREE_TRAFFIC });
    expect(await loadFree(store)).toEqual({ design: FREE_START, traffic: FREE_TRAFFIC });
  });
});
