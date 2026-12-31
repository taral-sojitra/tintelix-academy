"use client";

import dynamic from "next/dynamic";
import { PracticeHeader } from "./PracticeHeader";

/**
 * Practice needs the whole question bank, so its view is its own download: fetched when someone opens Practice, not
 * when another page merely links here. Until it arrives, the page shows what Practice shows before it has read the
 * device's cards.
 */
const PracticeView = dynamic(() => import("./PracticeView").then((m) => m.PracticeView), {
  loading: () => (
    <main className="page narrow px-page">
      <PracticeHeader />
    </main>
  ),
});

export function PracticeLoader() {
  return <PracticeView />;
}
