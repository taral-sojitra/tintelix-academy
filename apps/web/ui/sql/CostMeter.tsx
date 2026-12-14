import type { SceneRun } from "@tintelix/sql";

const n = (v: number) => v.toLocaleString("en-IN");

const WRITES: Record<string, string> = { INSERT: "insert", UPDATE: "update", DELETE: "delete", MERGE: "change" };

/** The meter scene: how many rows the query read and pages it touched to return what it did, or for a write, what it wrote. */
export function CostMeter({ scene }: { scene: Extract<SceneRun, { kind: "meter" }> }) {
  const verb = scene.command ? WRITES[scene.command] : undefined;
  if (verb) {
    return (
      <div className="walk-meter">
        <p className="meter-line" data-measure="pages">
          <b>{n(scene.pages)}</b> {scene.pages === 1 ? "page" : "pages"} touched
        </p>
        <p className="meter-note">
          Postgres touched {n(scene.pages)} {scene.pages === 1 ? "page" : "pages"} to {verb} {n(scene.returned)} {scene.returned === 1 ? "row" : "rows"}: the table&apos;s, and every index&apos;s.
        </p>
      </div>
    );
  }
  const share = scene.rowsRead ? Math.max(2, Math.round((scene.returned / scene.rowsRead) * 100)) : 0;
  return (
    <div className="walk-meter">
      <p className="meter-line" data-measure="read">
        <b>{n(scene.rowsRead)}</b> {scene.rowsRead === 1 ? "row" : "rows"} read
      </p>
      <div className="meter-bar" aria-hidden="true">
        <span style={{ width: `${share}%` }} />
      </div>
      <p className="meter-line" data-measure="pages">
        <b>{n(scene.pages)}</b> {scene.pages === 1 ? "page" : "pages"} touched
      </p>
      <p className="meter-note">
        Postgres read {n(scene.rowsRead)} {scene.rowsRead === 1 ? "row" : "rows"} to return {n(scene.returned)}.
      </p>
    </div>
  );
}
