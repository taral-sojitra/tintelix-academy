import type { RunOutcome, SceneRun } from "@tintelix/sql";
import { ResultTable } from "./ResultTable";

const rows = (n: number) => `${n} ${n === 1 ? "row" : "rows"}`;

/** What changed between the earlier run and this one, in a sentence. */
function note(scene: Extract<SceneRun, { kind: "rewind" }>, n: number, after: RunOutcome | null): string {
  const { before } = scene;
  if (!before.ok) return `Step ${n}'s query failed: ${before.message}`;
  const now = after?.ok ? `this step returns ${after.rowCount}.` : "this step's query failed.";
  const head = `Step ${n} returned ${rows(before.rowCount)}; ${now}`;
  if (!after?.ok) return head;
  if (before.result.columns.length !== after.result.columns.length) return `${head} The columns differ, so the rows aren't matched up.`;
  const back = scene.afterMarks.filter((m) => m === "new").length;
  const went = scene.beforeMarks.filter((m) => m === "gone").length;
  if (!back && !went) return `${head} The same rows.`;
  return `${head} ${[back && `${back} came back`, went && `${went} went`].filter(Boolean).join(" and ")}.`;
}

/** The rewind scene: an earlier step's query run again on this step's data, with the rows this step dropped marked. */
export function Rewind({ scene, n, after }: { scene: Extract<SceneRun, { kind: "rewind" }>; n: number; after: RunOutcome | null }) {
  return (
    <div className="walk-rewind">
      <span className="walk-table-name">
        Rewound: Step {n}, {scene.title}
      </span>
      {scene.before.ok && scene.before.result.columns.length > 0 && (
        <ResultTable columns={scene.before.result.columns} rows={scene.before.result.rows} marks={scene.beforeMarks} caption={`Step ${n}'s result`} />
      )}
      <p className="rewind-note">{note(scene, n, after)}</p>
    </div>
  );
}
