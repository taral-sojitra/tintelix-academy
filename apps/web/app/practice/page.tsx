import type { Metadata } from "next";
import { pageMeta } from "../site";
import { PracticeLoader } from "../../ui/practice/PracticeLoader";
import "../../ui/practice/practice.css";
// Task cards use the SQL lessons' editor, feedback and result table, the API lessons' reply, and the Linux terminal.
import "../../ui/sql/sql.css";
import "../../ui/api/api.css";
import "../../ui/shell/shell.css";
// DSA prediction cards use the DSA lessons' code panel and note.
import "../../ui/dsa/dsa.css";

export const metadata: Metadata = pageMeta({ title: "Practice", description: "Questions from your lessons come back just before you'd forget them: wrong ones tomorrow, right ones later. Kept on your device.", path: "/practice" });

/** Practice: spaced review of lesson predictions and the question bank, kept on this device. */
export default function PracticePage() {
  return <PracticeLoader />;
}
