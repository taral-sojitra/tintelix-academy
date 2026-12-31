import { PARTS, type GoalCheck, type LabResult } from "@tintelix/content/lab";
import type { LabChallenge, LabDesign } from "@tintelix/schema";
import { busyPct as pct, num } from "./wires";

/** A part's name for the results, with which half of a database it means. */
function partName(design: LabDesign, id: string, which?: "primary" | "replicas"): string {
  const p = design.parts.find((q) => q.id === id);
  const name = p ? PARTS[p.kind].name : id;
  return which ? `${name} (${which === "primary" ? "primary" : "read replicas"})` : name;
}

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** The goals with ✓ or ✗, then the busiest or overloaded part, or why the design can't run. */
export function Results({ challenge, design, result, checks }: { challenge: LabChallenge; design: LabDesign; result: LabResult; checks: GoalCheck[] }) {
  if (!result.ok) return <p className="lab-cant">{result.problem}</p>;
  const [served, p99, jobs, oneDown, fresh, machines] = (["served", "p99", "jobs", "oneDown", "fresh", "machines"] as const).map((id) => checks.find((g) => g.id === id));
  const t = challenge.traffic;
  // With a flood, only normal requests count; with a partner, some checkouts may be answered with the fallback.
  const servedLine = t.flood
    ? `Serves ${num(result.served)} of ${num(result.offered)} normal requests a second`
    : t.partner
      ? `Answers ${num(result.served)} of ${num(result.offered)} a second${result.fallback > 0 ? ` (${num(result.fallback)} with the fallback)` : ""}`
      : `Serves ${num(result.served)} of ${num(result.offered)} a second`;
  const flood = result.flood;
  const noun = result.jobs?.noun ?? "job";
  const mark = (met: boolean | undefined) => (met ? "✓" : "✗");
  const over = result.overloaded[0];
  const load = over ? result.parts[over]! : null;
  const busiest = result.busiest;
  const app = Object.values(result.parts).find((p) => p.kind === "app");
  return (
    <div className="lab-results">
      <ul className="lab-goal-results">
        <li className={served?.met ? "met" : "unmet"}>
          {mark(served?.met)} {servedLine}
        </li>
        {flood && (
          <li className="lab-note-line">
            {flood.refused > 0 ? `The flooding client got ${num(flood.passed)} a second; ${num(flood.refused)} a second were refused.` : `The flooding client's ${num(flood.offered)} a second all reached the app servers.`}
          </li>
        )}
        <li className={p99?.met ? "met" : "unmet"}>
          {mark(p99?.met)} p99: {result.p99 === null ? "climbs without end" : `${result.p99} ms`}
        </li>
        {jobs && result.jobs && (
          <li className={jobs.met ? "met" : "unmet"}>
            {jobs.met ? `✓ Every ${noun} is sent (${num(result.jobs.perSec)} a second)` : jobs.detail ? `✗ ${jobs.detail}` : `✗ Not every ${noun} is sent: some orders fail`}
          </li>
        )}
        {oneDown && <li className={oneDown.met ? "met" : "unmet"}>{oneDown.met ? "✓ Works with any one machine down" : `✗ ${oneDown.detail}`}</li>}
        {fresh && <li className={fresh.met ? "met" : "unmet"}>{fresh.met ? "✓ Every read is fresh" : `✗ ${fresh.detail}`}</li>}
        <li className={machines?.met ? "met" : "unmet"}>
          {mark(machines?.met)} {result.machines} {result.machines === 1 ? "machine" : "machines"}
        </li>
      </ul>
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
