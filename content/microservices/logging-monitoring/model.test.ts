import { formatOutput } from "@tintelix/schema/format";
import { loggingModel } from "./model";

const run = (extra: Record<string, number> = {}) => loggingModel.run({ ...loggingModel.defaults, ...extra }) as Record<string, number>;
const show = (extra: Record<string, number>, name: string) => formatOutput(name, run(extra)[name]!);
const series = (d: Record<string, number>, prefix: string) => Array.from({ length: 20 }, (_, i) => d[`${prefix}${i + 1}`]);

describe("logging and monitoring model", () => {
  it("5 services × 3 pods is 15 log files, about 45 min to search by hand; one store finds it in 5 s", () => {
    const d = run();
    expect([d.services, d.podsEach, d.logFiles, d.otherFiles, d.logStores, d.requestLines]).toEqual([5, 3, 15, 13, 1, 25]);
    expect([run({ linesPerRequest: 1 }).requestLines, run({ linesPerRequest: 40 }).requestLines]).toEqual([5, 200]);
    expect([show({}, "findSec"), show({}, "centralFindSec")]).toEqual(["45 min", "5 s"]);
  });

  it("2 million requests a day at 5 lines per service is 15 GB of logs a day", () => {
    expect([run().gbPerDay, run({ linesPerRequest: 1 }).gbPerDay, run({ linesPerRequest: 40 }).gbPerDay, run().requestsPerDay]).toEqual([15, 3, 120, 2_000_000]);
  });

  it("Payments' metrics: 1,400 requests a minute, 0.3% errors, p99 240 ms, scraped every 15 s", () => {
    expect([run().ratePerMin, show({}, "errBasePct"), show({}, "p99Ms"), show({}, "scrapeSec")]).toEqual([1400, "0.3%", "240 ms", "15 s"]);
  });

  it("the error series: two blips, then an incident from minute 13", () => {
    expect(series(run(), "err")).toEqual([0.3, 0.3, 3.1, 0.3, 0.3, 0.3, 0.3, 0.3, 2.6, 2.8, 2.7, 0.3, 8, 8, 8, 8, 8, 8, 8, 8]);
    expect(run().thresholdPct).toBe(2);
  });

  it("pages only when the rate has been over the line for forMin whole minutes", () => {
    const pagesAt = (forMin: number) => series(run({ forMin }), "page").flatMap((p, i) => (p ? [i + 1] : []));
    expect([1, 2, 3, 4, 5, 8].map(pagesAt)).toEqual([[3, 9, 13], [10, 14], [11, 15], [16], [17], [20]]);
    expect([1, 2, 3, 4, 5, 8].map((forMin) => run({ forMin }).falsePages)).toEqual([2, 1, 1, 0, 0, 0]);
    expect([show({ forMin: 1 }, "detectSec"), show({}, "detectSec"), show({ forMin: 8 }, "detectSec")]).toEqual(["60 s", "5 min", "8 min"]);
    for (let forMin = 1; forMin <= 8; forMin++) {
      const d = run({ forMin });
      const pages = pagesAt(forMin);
      expect(pages.filter((m) => m < 13)).toHaveLength(d.falsePages!);
      expect(pages.at(-1)).toBe(12 + forMin);
      for (const m of pages) for (let k = m - forMin + 1; k <= m; k++) expect(d[`err${k}`]).toBeGreaterThan(d.thresholdPct!);
    }
  });

  it("tells the widget its stage", () => {
    expect([0, 1, 2, 3, 4].map((mode) => run({ mode }).logStage)).toEqual([0, 1, 2, 3, 4]);
  });

  it("keeps out-of-range and missing inputs inside sensible bounds", () => {
    expect(run({ linesPerRequest: 0 }).gbPerDay).toBe(0);
    expect(run({ forMin: 0 }).forMin).toBe(1);
    expect(run({ forMin: 30 }).forMin).toBe(8);
    expect(run({ linesPerRequest: Number.NaN }).gbPerDay).toBe(15);
    expect(run({ mode: 7 }).mode).toBe(4);
  });
});
