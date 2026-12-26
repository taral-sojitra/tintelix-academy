import { formatOutput } from "@tintelix/schema/format";
import { kubernetesModel } from "./model";

const run = (extra: Record<string, number> = {}) => kubernetesModel.run({ ...kubernetesModel.defaults, ...extra }) as Record<string, number>;
const show = (extra: Record<string, number>, name: string) => formatOutput(name, run(extra)[name]!);

describe("kubernetes model", () => {
  it("run by hand, a dead server leaves 2 of 3 copies for about 40 min", () => {
    expect([run().byHandRunning, run().byHandWanted, show({}, "manualFixSec")]).toEqual([2, 3, "40 min"]);
  });

  it("a deleted pod is back in 5 s; a dead node's pods move after 50 s plus 300 s", () => {
    expect([show({}, "podReplaceSec"), show({}, "notReadySec"), show({}, "evictSec"), run().nodeReplaceSec]).toEqual(["5 s", "50 s", "5 min", 350]);
  });

  it("losing node-3 loses its share of the pods; with one replica, that's an outage until it moves", () => {
    const cases = [1, 2, 3, 4, 5, 9].map((replicas) => {
      const d = run({ replicas });
      return [replicas, d.podsN1, d.podsN2, d.podsN3, d.lostPods, d.leftPods, d.capacityLeftPct, d.outageSec];
    });
    expect(cases).toEqual([
      [1, 0, 0, 1, 1, 0, 0, 350],
      [2, 0, 1, 1, 1, 1, 50, 0],
      [3, 1, 1, 1, 1, 2, 67, 0],
      [4, 1, 1, 2, 2, 2, 50, 0],
      [5, 1, 2, 2, 2, 3, 60, 0],
      [9, 3, 3, 3, 3, 6, 67, 0],
    ]);
    for (let replicas = 1; replicas <= 9; replicas++) {
      const d = run({ replicas });
      expect(d.podsN1! + d.podsN2! + d.podsN3!).toBe(replicas);
      expect(d.outageSec! > 0).toBe(replicas === 1);
      expect(d.noPodsLeft).toBe(replicas === 1 ? 1 : 0);
      expect(d.healTwo).toBe(d.lostPods! >= 2 ? 1 : 0);
    }
  });

  it("a rolling update with none unavailable never drops below the replica count; more allowed down is faster", () => {
    expect([run().unavailableAllowed, run().minReady, show({}, "rolloutSec"), show({}, "graceSec")]).toEqual([0, 3, "60 s", "30 s"]);
    expect([run({ maxUnavailable: 1 }).minReady, show({ maxUnavailable: 1 }, "rolloutSec")]).toEqual([2, "40 s"]);
    expect([run({ maxUnavailable: 2 }).minReady, show({ maxUnavailable: 2 }, "rolloutSec")]).toEqual([1, "20 s"]);
    for (let replicas = 1; replicas <= 9; replicas++) {
      expect(run({ replicas, maxUnavailable: 0 }).minReady).toBe(replicas);
      expect(run({ replicas, maxUnavailable: 2 }).unavailableAllowed).toBeLessThanOrEqual(replicas);
    }
    expect([run({ replicas: 1, maxUnavailable: 2 }).unavailableAllowed, run({ replicas: 1, maxUnavailable: 2 }).minReady]).toEqual([1, 0]);
  });

  it("marks node-3 down while it's dead, and tells the widget its stage", () => {
    expect([0, 1, 2, 3, 4].map((mode) => run({ mode }).node3Down)).toEqual([1, 0, 1, 0, 0]);
    expect([0, 1, 2, 3, 4].map((mode) => run({ mode }).k8sStage)).toEqual([0, 1, 2, 3, 4]);
  });

  it("keeps out-of-range and missing inputs inside sensible bounds", () => {
    expect(run({ replicas: 0 }).replicas).toBe(1);
    expect(run({ replicas: 40 }).replicas).toBe(9);
    expect(run({ maxUnavailable: -1 }).minReady).toBe(3);
    expect(run({ replicas: Number.NaN }).replicas).toBe(3);
    expect(run({ mode: 6 }).mode).toBe(4);
  });
});
