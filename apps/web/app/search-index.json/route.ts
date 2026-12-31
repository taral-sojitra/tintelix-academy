import { searchDocs } from "@tintelix/content/search";

// Made once when the site is built, and served as a plain file.
export const dynamic = "force-static";

/** Everything site search can find. The search window fetches it the first time it opens. */
export function GET() {
  return Response.json(searchDocs());
}
