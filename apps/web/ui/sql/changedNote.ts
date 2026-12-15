const rows = (n: number) => `${n} ${n === 1 ? "row" : "rows"}`;
const FRESH = "Every run starts from a fresh shop.";

/** What a run that returns no rows did: a write's count, or what a transaction ended by COMMIT or ROLLBACK changed. */
export function changedNote(command: string, n: number): string {
  if (command === "COMMIT") return `The transaction was committed: it changed ${rows(n)}. ${FRESH}`;
  if (command === "ROLLBACK") return n ? `The transaction was rolled back, so none of its ${n} changed ${n === 1 ? "row was" : "rows were"} kept.` : "The transaction was rolled back. It hadn't changed any rows.";
  return `${command} changed ${rows(n)}. ${FRESH}`;
}
