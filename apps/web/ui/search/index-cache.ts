import type { SearchDoc } from "@tintelix/content/search";

/** Said when the window's code or the index can't be fetched. */
export const LOAD_FAILED = "Search couldn't load. Check your connection and try again.";

/** How long the index may take before search says it couldn't load, rather than "Loading…" forever. */
const LIMIT_MS = 15_000;

let cache: Promise<SearchDoc[]> | null = null;

/** The site's search index, fetched the first time search opens and kept for the rest of the visit; a failed or stalled fetch is tried again next time. */
export function fetchDocs(): Promise<SearchDoc[]> {
  cache ??= new Promise<SearchDoc[]>((resolve, reject) => {
    const stop = new AbortController();
    const timer = setTimeout(() => {
      stop.abort();
      reject(new Error("search index: timed out"));
    }, LIMIT_MS);
    fetch("/search-index.json", { signal: stop.signal })
      .then((r) => {
        if (!r.ok) throw new Error(`search index: ${r.status}`);
        return r.json() as Promise<SearchDoc[]>;
      })
      .then(resolve, reject)
      .finally(() => clearTimeout(timer));
  }).catch((e: unknown) => {
    cache = null;
    throw e;
  });
  return cache;
}

/** For tests: start the visit again with nothing fetched. */
export function forgetIndex(): void {
  cache = null;
}
