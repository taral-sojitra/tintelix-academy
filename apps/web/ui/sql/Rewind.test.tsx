import type { RunOutcome, SceneRun } from "@tintelix/sql";
import { rewindNote } from "./Rewind";

const run = (rows: unknown[][], columns = ["name"]): RunOutcome => ({ ok: true, result: { columns, rows }, command: "SELECT", rowCount: rows.length, ms: 1 });
const scene = (before: RunOutcome, beforeMarks: string[], afterMarks: string[]) =>
  ({ kind: "rewind", of: "x", title: "X", before, beforeMarks, afterMarks }) as Extract<SceneRun, { kind: "rewind" }>;

describe("rewindNote", () => {
  it("counts the rows that are new when the fix only adds rows", () => {
    const s = scene(run([["a"], ["b"]]), ["plain", "plain"], ["plain", "new", "plain", "new"]);
    expect(rewindNote(s, 3, run([["a"], ["c"], ["b"], ["d"]]))).toBe("Step 3 returned 2 rows; this step returns 4. 2 rows are new.");
  });

  it("says every row differs when no row survives, as when a total is corrected", () => {
    const s = scene(run([["949630"]]), ["gone"], ["new"]);
    expect(rewindNote(s, 4, run([["311297"]]))).toBe("Step 4 returned 1 row; this step returns 1. Every row differs.");
  });

  it("counts new and gone rows when some stay", () => {
    const s = scene(run([["a"], ["b"]]), ["plain", "gone"], ["plain", "new", "new"]);
    expect(rewindNote(s, 2, run([["a"], ["c"], ["d"]]))).toBe("Step 2 returned 2 rows; this step returns 3. 2 rows are new and 1 is gone.");
  });

  it("says when the rows are the same", () => {
    const s = scene(run([["a"]]), ["plain"], ["plain"]);
    expect(rewindNote(s, 2, run([["a"]]))).toBe("Step 2 returned 1 row; this step returns 1. The same rows.");
  });

  it("explains a failed earlier query, a failed fix, and columns that don't line up", () => {
    expect(rewindNote(scene({ ok: false, message: "There's no column called nmae." }, [], []), 2, run([["a"]]))).toBe("Step 2's query failed: There's no column called nmae.");
    expect(rewindNote(scene(run([["a"]]), [], []), 2, { ok: false, message: "boom" })).toBe("Step 2 returned 1 row; this step's query failed.");
    expect(rewindNote(scene(run([["a"]]), [], []), 2, run([["a", 1]], ["name", "n"]))).toBe("Step 2 returned 1 row; this step returns 1. The columns differ, so the rows aren't matched up.");
  });
});
