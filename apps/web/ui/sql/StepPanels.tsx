"use client";

import type { AppView, SqlStep } from "@tintelix/schema";
import type { StepRun } from "@tintelix/sql";
import { AppScreen } from "./AppScreen";
import { CostMeter } from "./CostMeter";
import { PlanTree } from "./PlanTree";
import { ReplayStage } from "./Replay";
import { Requests } from "./Requests";
import { Lanes } from "./Lanes";
import { Rewind } from "./Rewind";
import { ResultTable, type Pin } from "./ResultTable";

export type Panel = "database" | "result" | "app";
const NAMES: Record<Panel, string> = { database: "Database", result: "Result", app: "App" };

/** Which panel a phone opens first: the result for steps that run a query, the tables for the rest. */
/** The tab a phone opens a step on: Database for a scene (it's drawn there) and for tables, Result for a query's answer. */
export const firstTab = (step: SqlStep): Panel => (step.scene || step.tag === "concept" || step.tag === "data-change" ? "database" : "result");

/** The panels a step has: App only when it has a view and runs a query. */
export const panelsFor = (step: SqlStep, view: AppView | null): Panel[] => (view && step.sql ? ["database", "result", "app"] : ["database", "result"]);

/** Numbered callouts, split by the panel they're pinned in. */
function pinsFor(step: SqlStep, panel: "database" | "result", table?: string): Pin[] {
  return (step.callouts ?? []).flatMap((c, i) =>
    c.on.panel === panel && (!table || !c.on.table || c.on.table === table) ? [{ n: i + 1, column: c.on.column, row: c.on.row }] : [],
  );
}

/**
 * Database, Result and App side by side; below 960 px, one at a time behind tabs (LLD §13). A prediction that
 * hasn't been answered covers Result and App, so the answer can't be read off them.
 */
export function StepPanels({
  step,
  view,
  run,
  waiting,
  covered,
  tab,
  onTab,
  reduced,
  numberOf = () => 0,
}: {
  step: SqlStep;
  view: AppView | null;
  run: StepRun | undefined;
  /** Shown in Database while there's no run yet. */
  waiting: string;
  covered: boolean;
  tab: Panel;
  onTab: (p: Panel) => void;
  reduced: boolean;
  /** A step's number in the walk, from its id: a rewind names the step it replays. */
  numberOf?: (id: string) => number;
}) {
  const panels = panelsFor(step, view);
  const current = panels.includes(tab) ? tab : "result";
  const outcome = run?.outcome ?? null;
  const cover = <p className="walk-cover">Answer the question above to see the result.</p>;

  const database = !run ? (
    <p className="walk-wait">{waiting}</p>
  ) : run.scene?.kind === "lanes" ? (
    covered ? cover : <Lanes scene={run.scene} />
  ) : run.scene?.kind === "rewind" ? (
    covered ? cover : <Rewind scene={run.scene} n={numberOf(run.scene.of)} after={outcome} />
  ) : run.scene?.kind === "requests" ? (
    covered ? cover : <Requests scene={run.scene} />
  ) : run.scene?.kind === "meter" ? (
    covered ? cover : <CostMeter scene={run.scene} />
  ) : run.scene?.kind === "plan" ? (
    covered ? cover : <PlanTree scene={run.scene} />
  ) : covered && run.replay?.supported ? (
    // Until the prediction is answered, only the tables as FROM reads them: later clauses would give it away.
    <div className="walk-table">
      <span className="walk-table-name">FROM, before the rest of the query</span>
      <ResultTable columns={run.replay.frames[0]!.columns} rows={run.replay.frames[0]!.rows} total={run.replay.frames[0]!.total} caption="The rows FROM reads" />
      <p className="walk-wait">The replay plays once you answer.</p>
    </div>
  ) : run.replay?.supported ? (
    <ReplayStage replay={run.replay} label="Database" quiet autoplay={!reduced} startAtEnd={reduced} pins={pinsFor(step, "database")} />
  ) : run.snapshot?.length ? (
    <>
      {run.replay && !run.replay.supported && <p className="walk-wait">{`${run.replay.reason.replace(/, so here's just its result\.$/, ".")} These are the tables it reads.`}</p>}
      {run.snapshot.map((t) => (
        <div key={t.table} className="walk-table">
          <span className="walk-table-name">{t.table}</span>
          <ResultTable columns={t.columns} rows={t.rows} total={t.total} caption={`The ${t.table} table`} pins={pinsFor(step, "database", t.table)} />
        </div>
      ))}
    </>
  ) : (
    <p className="walk-wait">{run.replay && !run.replay.supported ? run.replay.reason.replace(/, so here's just its result\.$/, ".") : "Nothing to show for the tables in this step."}</p>
  );

  const result =
    covered ? cover
    : !run ? <p className="walk-wait">The result shows here.</p>
    : !outcome ? <p className="walk-wait">Nothing runs in this step: it's about the idea.</p>
    : !outcome.ok ? <p className="walk-fail">{outcome.message}</p>
    : outcome.result.columns.length ? <ResultTable columns={outcome.result.columns} rows={outcome.result.rows} marks={run.scene?.kind === "rewind" ? run.scene.afterMarks : undefined} caption="Result" pins={pinsFor(step, "result")} />
    : <p className="walk-wait">{outcome.rowCount} {outcome.rowCount === 1 ? "row" : "rows"} changed.</p>;

  const app =
    covered ? cover
    : outcome?.ok && outcome.result.columns.length && view ? <AppScreen view={view} result={outcome.result} />
    : <p className="walk-wait">{outcome && !outcome.ok ? "The query failed, so the page has nothing to show." : "The page shows here."}</p>;

  const body: Record<Panel, React.ReactNode> = { database, result, app };
  // The ARIA tab pattern: arrows move between tabs, Home and End jump to the ends, and focus follows the choice.
  const onTabKey = (e: React.KeyboardEvent, p: Panel) => {
    const i = panels.indexOf(p);
    const to = e.key === "ArrowRight" ? panels[(i + 1) % panels.length] : e.key === "ArrowLeft" ? panels[(i - 1 + panels.length) % panels.length] : e.key === "Home" ? panels[0] : e.key === "End" ? panels.at(-1) : undefined;
    if (!to) return;
    e.preventDefault();
    e.stopPropagation();
    onTab(to);
    document.getElementById(`walk-tab-${to}`)?.focus();
  };
  return (
    <div className="walk-panels" data-count={panels.length}>
      <div className="walk-tabs" role="tablist" aria-label="Panels">
        {panels.map((p) => (
          <button key={p} type="button" role="tab" id={`walk-tab-${p}`} aria-selected={p === current} aria-controls={`walk-panel-${p}`} tabIndex={p === current ? 0 : -1} onClick={() => onTab(p)} onKeyDown={(e) => onTabKey(e, p)}>
            {NAMES[p]}
          </button>
        ))}
      </div>
      {panels.map((p) => (
        <section key={p} id={`walk-panel-${p}`} data-panel={p} role="tabpanel" className={`walk-panel${p === current ? " on" : ""}`} aria-labelledby={`walk-h-${p}`}>
          <h4 id={`walk-h-${p}`}>{NAMES[p]}</h4>
          {body[p]}
        </section>
      ))}
    </div>
  );
}
