import type { Metadata } from "next";
import { PracticeView } from "../../ui/practice/PracticeView";
import "../../ui/practice/practice.css";
// Task cards use the SQL lessons' editor, feedback and result table.
import "../../ui/sql/sql.css";
import "../../ui/api/api.css";

export const metadata: Metadata = { title: "Practice" };

/** Practice: spaced review of lesson predictions and the question bank, kept on this device. */
export default function PracticePage() {
  return <PracticeView />;
}
