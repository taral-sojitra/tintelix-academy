"use client";

import Link from "next/link";
import { labChallenges } from "@tintelix/content/lab";
import type { Store } from "@tintelix/store";
import { useEffect, useState } from "react";
import { getStore } from "../store";
import { labStatus, loadSave, type LabStatus } from "./saved";
import { num } from "./wires";

/** Every challenge as a card, with its status in this browser. */
export function LabIndex({ store: given }: { store?: Store } = {}) {
  const store = given ?? getStore();
  const [status, setStatus] = useState<Record<string, LabStatus>>({});
  useEffect(() => {
    let live = true;
    void Promise.all(labChallenges.map(async (c) => [c.id, labStatus(await loadSave(store, c))] as const)).then((pairs) => {
      if (live) setStatus(Object.fromEntries(pairs));
    });
    return () => {
      live = false;
    };
  }, [store]);
  return (
    <>
      <ul className="lab-cards">
        {labChallenges.map((c) => {
          const s = status[c.id] ?? "Not started";
          return (
            <li key={c.id}>
              <Link className={`lab-card${s === "Passed ✓" ? " passed" : ""}`} href={`/lab/${c.id}`}>
                <span className="lab-card-head">
                  <b className="lab-card-title">{c.title}</b>
                  <span className="lab-badge">{s}</span>
                </span>
                <span className="lab-card-line">{c.oneLine}</span>
                <span className="lab-card-goals">
                  {[`${num(c.traffic.reads + c.traffic.writes)} requests a second`, `p99 under ${c.goals.p99Ms} ms`, c.goals.oneDown && "one machine down", c.goals.freshReads && "fresh reads", `at most ${c.goals.machines} machines`].filter(Boolean).join(" · ")}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="lab-more">Three more are on the way: messaging, services and staying up.</p>
    </>
  );
}
