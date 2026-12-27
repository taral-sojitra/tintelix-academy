"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Store } from "@tintelix/store";
import { Icon } from "../Icon";
import { getStore } from "../store";
import { loadPractice } from "./data";

/** Home's Due today card: shown only when this browser keeps answers and something is due. */
export function DueCard({ store: given, now }: { store?: Store; now?: Date } = {}) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let live = true;
    void loadPractice(given ?? getStore(), now ?? new Date()).then((d) => {
      if (live) setCount(d.available ? d.due.length + d.fresh.length : 0);
    });
    return () => {
      live = false;
    };
  }, [given, now]);
  if (count === 0) return null;
  return (
    <section className="px-duecard" aria-labelledby="px-duecard">
      <div>
        <span className="eyebrow">
          <Icon name="practice" />
          Practice
        </span>
        <h2 id="px-duecard">Due today</h2>
        <p>
          {count} {count === 1 ? "card" : "cards"} to review
        </p>
      </div>
      <Link className="btn primary" href="/practice">
        Review now
      </Link>
    </section>
  );
}
