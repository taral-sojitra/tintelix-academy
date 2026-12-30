import type { Metadata } from "next";
import { LabIndex } from "../../ui/lab/LabIndex";
import "../../ui/lab/lab.css";

export const metadata: Metadata = { title: "Design Lab" };

/** Design Lab: the challenges, each with its status in this browser. */
export default function LabPage() {
  return (
    <main className="page">
      <header className="page-head">
        <h1>Design Lab</h1>
        <p className="lead">Design systems that hold up under load. Each challenge gives you traffic and limits. Build with the parts the lessons use, run the load, and see what breaks.</p>
      </header>
      <LabIndex />
      <p className="lab-more">More challenges are on the way: one for each System Design module.</p>
    </main>
  );
}
