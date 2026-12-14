import type { PlanTreeNode, SceneRun } from "@tintelix/sql";

const n = (v: number) => (Number.isInteger(v) ? v : Math.round(v * 100) / 100).toLocaleString("en-IN");
const rows = (v: number) => `${n(v)} ${v === 1 ? "row" : "rows"}`;

function flatten(node: PlanTreeNode, depth: number, out: { node: PlanTreeNode; depth: number }[]) {
  out.push({ node, depth });
  for (const c of node.children) flatten(c, depth + 1, out);
  return out;
}

/** The plan scene: EXPLAIN's tree as Postgres prints it, root on top, with estimated (and, analyzed, actual) rows. */
export function PlanTree({ scene }: { scene: Extract<SceneRun, { kind: "plan" }> }) {
  const lines = flatten(scene.root, 0, []);
  return (
    <div className="walk-plan">
      <ul className="plan-tree">
        {lines.map(({ node, depth }, i) => (
          <li key={i} className="plan-node" data-depth={depth} style={{ paddingInlineStart: `${depth * 1.25}rem` }}>
            {depth > 0 && <span className="plan-up" aria-hidden="true">↑ </span>}
            <span className="plan-label">{node.label}</span>
            {node.detail && <span className="plan-detail">{node.detail}</span>}
            {/* A write node's rows are what it returns (none without RETURNING), not what it wrote: its child shows those. */}
            {node.type !== "ModifyTable" && (
              <span className="plan-rows">
                estimated {rows(node.est)}
                {node.actual !== undefined && ` · actual ${n(node.actual)}${node.loops && node.loops > 1 ? ` × ${n(node.loops)} loops` : ""}`}
              </span>
            )}
            {node.removed ? <span className="plan-removed">{rows(node.removed)} removed by the filter</span> : null}
          </li>
        ))}
      </ul>
      {lines.length > 1 && (
        <p className="plan-note">
          Read it from the bottom up: the scans at the bottom read the tables, and each line passes its rows up to the line it sits under. The top line returns the result.
        </p>
      )}
    </div>
  );
}
