import type { SceneRun } from "@tintelix/sql";

/** How many sends are listed before the rest fold into one line. */
const SHOWN = 3;

/** The requests scene: each call the app sends the database, numbered, with the rows that came back. */
export function Requests({ scene }: { scene: Extract<SceneRun, { kind: "requests" }> }) {
  const n = scene.sent.length;
  const more = n - SHOWN;
  return (
    <div className="walk-requests">
      <div className="req-ends" aria-hidden="true">
        <span>App</span>
        <span>Database</span>
      </div>
      <ol>
        {scene.sent.slice(0, SHOWN).map((s, i) => (
          <li key={i}>
            <span className="req-no">{i + 1}</span>
            <code className="req-sql">
              {s.sql}
              {s.param !== undefined && `   ($1 = ${s.param})`}
            </code>
            <span className="req-back">
              {s.rows} {s.rows === 1 ? "row" : "rows"} back
            </span>
          </li>
        ))}
      </ol>
      {more > 0 && <p className="req-more">and {more} more like it</p>}
      <p className="req-count">
        {n} {n === 1 ? "request" : "requests"} sent
      </p>
      {scene.capped && scene.wanted !== undefined && (
        <p className="req-cap">
          This page would send {scene.wanted} requests; the walkthrough stops at {n}.
        </p>
      )}
    </div>
  );
}
