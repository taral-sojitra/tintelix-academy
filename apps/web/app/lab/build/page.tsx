import type { Metadata } from "next";
import { pageMeta } from "../../site";
import { FreeView } from "../../../ui/lab/FreeView";
import "../../../ui/lab/lab.css";

export const metadata: Metadata = pageMeta({ title: "Free build · Design Lab", description: "Every part, your own traffic, and numbers that change as you build. Share a design as a link.", path: "/lab/build" });

/** Design Lab's free build: every part and the learner's own traffic. A shared design arrives after the `#`. */
export default function FreeBuildPage() {
  return <FreeView />;
}
