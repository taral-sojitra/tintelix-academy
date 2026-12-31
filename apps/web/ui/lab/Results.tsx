import { PARTS, type GoalCheck, type LabResult } from "@tintelix/content/lab";
import type { LabDesign, LabTraffic } from "@tintelix/schema";
import { busyPct as pct, num } from "./wires";

/** A part's name for the results, with which half of a database it means. */
function partName(design: LabDesign, id: string, which?: "primary" | "replicas"): string {
  const p = design.parts.find((q) => q.id === id);
  const name = p ? PARTS[p.kind].name : id;
  return which ? `${name} (${which === "primary" ? "primary" : "read replicas"})` : name;
}

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

type Ok = Extract<LabResult, { ok: true }>;

/** "Serves 2,200 of 2,200 a second": only normal requests with a flood; with a partner, some checkouts may be answered with the fallback. */
function servedLine(result: Ok, t: LabTraffic): string {
  if (t.flood) return `Serves ${num(result.served)} of ${num(result.offered)} normal requests a second`;
  if (t.partner) return `Answers ${num(result.served)} of ${num(result.offered)} a second${result.fallback > 0 ? ` (${num(result.fallback)} with the fallback)` : ""}`;
  return `Serves ${num(result.served)} of ${num(result.offered)} a second`;
}

const p99Text = (result: Ok) => (result.p99 === null ? "climbs without end" : `${result.p99} ms`);
const machinesText = (n: number) => `${n} ${n === 1 ? "machine" : "machines"}`;

/** One line for a screen reader after a change: "Serves 2,200 of 2,200 a second, p99 27 ms, 3 machines", or why the design can't run. */
export function summaryLine(result: LabResult, t: LabTraffic): string {
  if (!result.ok) return result.problem;
  return `${servedLine(result, t)}, p99 ${p99Text(result)}, ${machinesText(result.machines)}`;
}

/**
 * The goals with ✓ or ✗ (or, with no goals, the same measurements unmarked), then the busiest or
 * overloaded part, or why the design can't run.
 */
export function Results({ traffic: t, design, result, checks }: { traffic: LabTraffic; design: LabDesign; result: LabResult; checks?: GoalCheck[] }) {
  if (!result.ok) return <p className="lab-cant">{result.problem}</p>;
  const check = (id: GoalCheck["id"]) => checks?.find((g) => g.id === id);
  const [served, p99, jobs, oneDown, fresh, machines] = (["served", "p99", "jobs", "oneDown", "fresh", "machines"] as const).map(check);
  const flood = result.flood;
  const noun = result.jobs?.noun ?? "job";
  // Measurements carry a mark only when there are goals to meet.
  const mark = (met: boolean | undefined) => (checks ? (met ? "✓ " : "✗ ") : "");
  const cls = (met: boolean | undefined) => (checks ? (met ? "met" : "unmet") : "measure");
  const jobsLine = (j: NonNullable<Ok["jobs"]>) =>
    j.done ? `Every ${noun} is sent (${num(j.perSec)} a second)` : j.workersBusy !== null && j.workersBusy >= 1 ? `Workers fall behind: ${pct(j.workersBusy)} busy, so the queue grows without end` : `Not every ${noun} is sent: some orders fail`;
  const over = result.overloaded[0];
  const load = over ? result.parts[over]! : null;
  const busiest = result.busiest;
  const app = Object.values(result.parts).find((p) => p.kind === "app");
  return (
    <div className="lab-results">
      <ul className="lab-goal-results">
        <li className={cls(served?.met)}>
          {mark(served?.met)}
          {servedLine(result, t)}
        </li>
        <li className={cls(p99?.met)}>
          {mark(p99?.met)}p99: {p99Text(result)}
        </li>
        {result.jobs && (!checks || jobs) && (
          <li className={cls(jobs?.met)}>
            {mark(jobs?.met)}
            {jobs?.detail ?? jobsLine(result.jobs)}
          </li>
        )}
        {oneDown && <li className={oneDown.met ? "met" : "unmet"}>{oneDown.met ? "✓ Works with any one machine down" : `✗ ${oneDown.detail}`}</li>}
        {fresh && <li className={fresh.met ? "met" : "unmet"}>{fresh.met ? "✓ Every read is fresh" : `✗ ${fresh.detail}`}</li>}
        <li className={cls(machines?.met)}>
          {mark(machines?.met)}
          {machinesText(result.machines)}
        </li>
      </ul>
      {flood && (
        <p className="lab-verdict">
          {flood.refused > 0 ? `The flooding client got ${num(flood.passed)} a second; ${num(flood.refused)} a second were refused.` : `The flooding client's ${num(flood.offered)} a second all reached the app servers.`}
        </p>
      )}
      {load?.kind === "workers" ? (
        <p className="lab-verdict">
          Overloaded: {partName(design, load.id)}, {pct(load.busy)} busy. {cap(noun)}s pile up in the queue faster than workers can send them.
        </p>
      ) : load ? (
        <p className="lab-verdict">
          Overloaded: {partName(design, load.id, load.primary !== undefined ? ((load.primary ?? 0) >= (load.replicas ?? 0) ? "primary" : "replicas") : undefined)}, {pct(load.busy)} busy. Its line grows without end, so requests time out.
        </p>
      ) : (
        <p className="lab-verdict">
          Busiest: {partName(design, busiest.id, busiest.which)}, {pct(busiest.busy)} busy.
        </p>
      )}
      {!load && busiest.busy >= 0.9 && (
        <p className="lab-hint">
          Near full, requests wait in line, so p99 climbs (<a href="/system-design/queueing">Queueing lesson</a>)
        </p>
      )}
      {app && app.idle > 0 && (
        <p className="lab-hint">
          Without a load balancer, every request lands on one app server; the other {app.idle} sit{app.idle === 1 ? "s" : ""} idle.
        </p>
      )}
    </div>
  );
}
