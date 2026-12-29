/**
 * The task a ?task= link names (Practice's "Go to the lesson task"), as an index into `tasks`, or -1. The link has
 * done its job once read, so it's dropped from the address, as ?step= is; a link naming no task is just dropped.
 */
export function takeTaskLink(tasks: { id: string }[]): number {
  const url = new URL(window.location.href);
  const id = url.searchParams.get("task");
  if (id === null) return -1;
  url.searchParams.delete("task");
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  return tasks.findIndex((t) => t.id === id);
}

/** Brings a task page's tasks into view once it has opened the linked one. */
export function showTasks() {
  requestAnimationFrame(() => document.getElementById("tasks")?.scrollIntoView?.({ block: "start" }));
}
