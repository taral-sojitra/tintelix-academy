"use client";

import dynamic from "next/dynamic";
import { PracticeHeader } from "./PracticeHeader";

/** What Practice shows when its own download doesn't arrive: the page stays, with a way to try again. */
function PracticeFailed() {
  return (
    <main className="page narrow px-page">
      <PracticeHeader />
      <div className="px-failed" role="alert">
        <h2>Practice didn&apos;t load</h2>
        <p>Check your connection, then reload the page.</p>
        <button type="button" className="btn primary" onClick={() => window.location.reload()}>
          Reload the page
        </button>
      </div>
    </main>
  );
}

/**
 * Practice needs the whole question bank, so its view is its own download: fetched when someone opens Practice, not
 * when another page merely links here. Until it arrives, the page shows what Practice shows before it has read the
 * device's cards; if it doesn't arrive, it says so (the download is kept as it went, so reloading is the real retry).
 */
const PracticeView = dynamic(() => import("./PracticeView").then((m) => m.PracticeView, () => PracticeFailed), {
  loading: () => (
    <main className="page narrow px-page">
      <PracticeHeader />
    </main>
  ),
});

export function PracticeLoader() {
  return <PracticeView />;
}
