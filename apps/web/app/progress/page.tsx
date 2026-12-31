import type { Metadata } from "next";
import { pageMeta } from "../site";
import { ProgressView } from "../../ui/progress/ProgressView";
import "../../ui/progress/progress.css";

export const metadata: Metadata = pageMeta({ title: "Your progress", description: "Back up, restore or clear the progress this browser keeps, and ask it to keep it.", path: "/progress" });

/** Your progress: what this browser keeps, with a backup, a restore, a request to keep it, and a fresh start. */
export default function ProgressPage() {
  return <ProgressView />;
}
