import type { Metadata } from "next";
import { FreeView } from "../../../ui/lab/FreeView";
import "../../../ui/lab/lab.css";

export const metadata: Metadata = { title: "Free build · Design Lab" };

/** Design Lab's free build: every part and the learner's own traffic. A shared design arrives after the `#`. */
export default function FreeBuildPage() {
  return <FreeView />;
}
