import type { SearchDoc } from "@tintelix/content/search";
import { prepareIndex, type Prepared } from "./match";

let cache: Promise<Prepared> | null = null;

/** The site's search index, fetched the first time search opens and kept for the rest of the visit; a failed fetch is tried again next time. */
export function fetchIndex(): Promise<Prepared> {
  cache ??= fetch("/search-index.json")
    .then((r) => {
      if (!r.ok) throw new Error(`search index: ${r.status}`);
      return r.json() as Promise<SearchDoc[]>;
    })
    .then(prepareIndex)
    .catch((e: unknown) => {
      cache = null;
      throw e;
    });
  return cache;
}

/** For tests: start the visit again with nothing fetched. */
export function forgetIndex(): void {
  cache = null;
}
