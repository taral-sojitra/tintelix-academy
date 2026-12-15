import type { RunOutcome, SceneRun } from "@tintelix/sql";

const DONE: Record<string, string> = { INSERT: "inserted", UPDATE: "updated", DELETE: "deleted" };
const CONTROL: Record<string, string> = { BEGIN: "Transaction started", COMMIT: "Committed", ROLLBACK: "Rolled back" };

/** A statement's outcome in a few words: rows read or changed, a transaction step, or the plain error. */
function said(outcome: RunOutcome): string {
  if (!outcome.ok) return outcome.message;
  if (CONTROL[outcome.command]) return CONTROL[outcome.command]!;
  const n = outcome.rowCount;
  // One value read: show it, since a story about what each side read turns on the value.
  const { columns, rows: got } = outcome.result;
  if (outcome.command === "SELECT" && columns.length === 1 && got.length === 1) return `Read ${columns[0]} = ${got[0]![0] === null ? "NULL" : String(got[0]![0])}`;
  const rows = `${n} ${n === 1 ? "row" : "rows"}`;
  return DONE[outcome.command] ? `${rows} ${DONE[outcome.command]}` : rows;
}

/** The lanes scene: two named lanes, each statement in its own lane and row, in the order they were played. */
export function Lanes({ scene }: { scene: Extract<SceneRun, { kind: "lanes" }> }) {
  return (
    <div className="walk-lanes">
      <p className="walk-wait">The lanes are played in turn: this database has one connection.</p>
      <div className="lanes-grid">
        {scene.names.map((name, lane) => (
          <span key={name} className="lane-head" style={{ gridColumn: lane + 1, gridRow: 1 }}>
            {name}
          </span>
        ))}
        {scene.played.map((p, k) => (
          <div key={k} className="lane-stmt" data-lane={p.lane} style={{ gridColumn: p.lane + 1, gridRow: k + 2 }}>
            <span className="lane-n">{k + 1}</span>
            <code className="lane-sql">{p.sql}</code>
            <span className="lane-note">{p.note}</span>
            {p.waitsFor !== undefined && <span className="lane-wait">Waits for {p.waitsFor + 1}</span>}
            <span className={p.outcome.ok ? "lane-ok" : "lane-fail"}>{said(p.outcome)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
