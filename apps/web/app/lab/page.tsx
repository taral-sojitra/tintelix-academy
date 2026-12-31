import type { Metadata } from "next";
import { pageMeta } from "../site";
import { LabIndex } from "../../ui/lab/LabIndex";
import "../../ui/lab/lab.css";

export const metadata: Metadata = pageMeta({ title: "Design Lab", description: "Design systems that hold up under load: each challenge gives you traffic and limits; build with the parts the lessons use, run the load, and see what breaks.", path: "/lab" });

/** Design Lab: the challenges, each with its status in this browser. */
export default function LabPage() {
  return (
    <main className="page">
      <header className="page-head">
        <h1>Design Lab</h1>
        <p className="lead">Design systems that hold up under load. Each challenge gives you traffic and limits. Build with the parts the lessons use, run the load, and see what breaks.</p>
      </header>
      <LabIndex />
    </main>
  );
}
