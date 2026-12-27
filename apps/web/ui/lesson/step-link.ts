/** The step a ?step=<id> link names, as an index into `stepIds`, or null when there's no link or it names no step. */
export function linkedStepIndex(stepIds: readonly string[]): number | null {
  const id = new URLSearchParams(window.location.search).get("step");
  const i = id === null ? -1 : stepIds.indexOf(id);
  return i < 0 ? null : i;
}

/** Drops ?step= from the address once its step is open, so a reload resumes as usual. */
export function dropStepLink(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("step")) return;
  url.searchParams.delete("step");
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
}
