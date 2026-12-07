import type { SceneRun } from "@tintelix/sql";

/** The requests scene: each call the app sends the database, numbered, with the rows that came back. */
export function Requests({ scene }: { scene: Extract<SceneRun, { kind: "requests" }> }) {
  const n = scene.sent.length;
  return (
    <div className="walk-requests">
      <div className="req-ends" aria-hidden="true">
        <span>App</span>
        <span>Database</span>
      </div>
      <ol>
        {scene.sent.map((s, i) => (
          <li key={i}>
            <span className="req-no">{i + 1}</span>
            <code className="req-sql">{s.sql}</code>
            <span className="req-back">
              {s.rows} {s.rows === 1 ? "row" : "rows"} back
            </span>
          </li>
        ))}
      </ol>
      <p className="req-count">
        {n} {n === 1 ? "request" : "requests"} sent
      </p>
    </div>
  );
}
