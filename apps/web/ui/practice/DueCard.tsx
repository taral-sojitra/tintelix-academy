"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Store } from "@tintelix/store";
import { Icon } from "../Icon";
import { getStore } from "../store";
import { countDue, type PracticeIndex } from "./due";

/**
 * Home's Due today card: shown only when this browser keeps answers and something is due. It counts from the small
 * index the page hands it, so Home loads no lesson content.
 */
export function DueCard({ index, store: given, now }: { index: PracticeIndex; store?: Store; now?: Date }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let live = true;
    void countDue(given ?? getStore(), index, now ?? new Date()).then((n) => {
      if (live) setCount(n);
    });
    return () => {
      live = false;
    };
  }, [index, given, now]);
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
