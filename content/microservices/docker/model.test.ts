import { formatOutput } from "@tintelix/schema/format";
import { dockerModel } from "./model";

const run = (extra: Record<string, number> = {}) => dockerModel.run({ ...dockerModel.defaults, ...extra }) as Record<string, number>;
const show = (extra: Record<string, number>, name: string) => formatOutput(name, run(extra)[name]!);

describe("docker model", () => {
  it("the laptop and the server differ in 3 versions; the image makes that 0", () => {
    expect([run().envDiffs, run().envDiffsFixed]).toEqual([3, 0]);
  });

  it("the image is 5 layers, 368 MB: Debian 75, Node 110, package files 1, npm ci 180, code 2", () => {
    const d = run();
    expect([d.baseMb, d.runtimeMb, d.pkgMb, d.depsMb, d.appMb, d.imageMb, d.layerCount]).toEqual([75, 110, 1, 180, 2, 368, 5]);
    expect(d.imageMb).toBe(d.baseMb! + d.runtimeMb! + d.pkgMb! + d.depsMb! + d.appMb!);
  });

  it("copying the code before npm ci rebuilds 92 s and pushes 183 MB per change; after it, 2 s and 2 MB", () => {
    const d = run();
    expect([d.badRebuildSec, d.goodRebuildSec, d.badPushMb, d.goodPushMb]).toEqual([92, 2, 183, 2]);
    expect([show({}, "badDailySec"), show({}, "goodDailySec"), d.badDailyMb, d.goodDailyMb]).toEqual(["61 min", "80 s", 7320, 80]);
    expect([show({ buildsPerDay: 5 }, "badDailySec"), show({ buildsPerDay: 5 }, "goodDailySec")]).toEqual(["8 min", "10 s"]);
    expect([show({ buildsPerDay: 200 }, "badDailySec"), show({ buildsPerDay: 200 }, "goodDailySec")]).toEqual(["5 h", "7 min"]);
  });

  it("a container is a process: PID 1 inside, 23514 on the host, started in 1 s against a 45 s VM boot", () => {
    expect([run().innerPid, run().hostPid, show({}, "containerStartSec"), show({}, "vmBootSec")]).toEqual([1, 23_514, "1 s", "45 s"]);
  });

  it("a limit under the 420 MB peak is killed 6 times an hour with exit code 137; at or over it, never", () => {
    expect([run().overLimit, run().fitsLimit, run().oomKillsPerHour, run().perHost]).toEqual([0, 1, 0, 28]);
    expect([run({ memLimitMb: 384 }).overLimit, run({ memLimitMb: 384 }).oomKillsPerHour, run().exitCode]).toEqual([1, 6, 137]);
    expect(run({ memLimitMb: 448 }).oomKillsPerHour).toBe(0);
    expect([run({ memLimitMb: 128 }).perHost, run({ memLimitMb: 1024 }).perHost, run().hostGb, run().peakMb]).toEqual([115, 14, 16, 420]);
    for (let mb = 128; mb <= 1024; mb += 64) {
      const d = run({ memLimitMb: mb });
      expect(d.overLimit! + d.fitsLimit!).toBe(1);
      expect(d.oomKillsPerHour! > 0).toBe(mb < 420);
    }
  });

  it("tells the widget its stage, and draws Orders down only in the limits step", () => {
    expect([0, 1, 2, 3, 4].map((mode) => run({ mode }).dockerStage)).toEqual([0, 1, 2, 3, 4]);
    expect([0, 1, 2, 3, 4].map((mode) => run({ mode, memLimitMb: 384 }).ordersDown)).toEqual([0, 0, 0, 0, 1]);
    expect(run({ mode: 4 }).ordersDown).toBe(0);
  });

  it("keeps out-of-range and missing inputs inside sensible bounds", () => {
    expect(run({ buildsPerDay: -2 }).badDailySec).toBe(0);
    expect(run({ memLimitMb: 0 }).perHost).toBeGreaterThan(0);
    expect(Number.isFinite(run({ memLimitMb: 0 }).perHost)).toBe(true);
    expect(run({ buildsPerDay: Number.NaN }).goodDailySec).toBe(80);
    expect(run({ mode: 8 }).mode).toBe(4);
  });
});
