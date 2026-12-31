"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Store } from "@tintelix/store";
import { getStore } from "../store";
import { ANYWAY_LIMIT, loadPractice, nextCardText, type PracticeData, type SessionCard } from "./data";
import { PRACTICE_HOME } from "./events";
import { PracticeHeader } from "./PracticeHeader";
import { needsBackup } from "../progress/backup";
import { ReviewSession } from "./ReviewSession";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The cards in a random order (Fisher–Yates). */
function shuffled<T>(xs: readonly T[]): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** The Practice page: what's due, the weakest topic and mastery, or a review session once one starts. */
export function PracticeView({ store: given, now: fixed }: { store?: Store; now?: Date } = {}) {
  const store = given ?? getStore();
  const [data, setData] = useState<PracticeData | null>(null);
  const [session, setSession] = useState<{ cards: SessionCard[]; countNew: boolean } | null>(null);
  const [nudge, setNudge] = useState(false);
  const reload = useCallback(() => {
    const at = fixed ?? new Date();
    void loadPractice(store, at).then(setData);
    void store.snapshot().then((s) => setNudge(needsBackup(s, at)));
  }, [store, fixed]);
  useEffect(reload, [reload]);
  // The top bar's Practice tab, clicked here, closes an open session.
  useEffect(() => {
    const home = () => {
      setSession(null);
      reload();
    };
    window.addEventListener(PRACTICE_HOME, home);
    return () => window.removeEventListener(PRACTICE_HOME, home);
  }, [reload]);

  if (session) {
    return (
      <main className="page narrow px-page">
        <ReviewSession
          cards={session.cards}
          store={store}
          now={() => fixed ?? new Date()}
          countNew={session.countNew}
          onExit={() => {
            setSession(null);
            reload();
          }}
        />
      </main>
    );
  }

  const total = data ? data.due.length + data.fresh.length : 0;
  const empty = data !== null && total === 0 && data.cards.length === 0;
  return (
    <main className="page narrow px-page">
      <PracticeHeader />
      {data && !data.available && (
        <p className="px-note">
          Answers won&apos;t be kept in this browser: its storage is blocked or turned off. <Link href="/progress">What this means</Link>
        </p>
      )}
      {nudge && (
        <p className="px-note px-backup">
          Your progress is only in this browser. <Link href="/progress">Back it up</Link>
        </p>
      )}
      {empty && (
        <section className="px-empty">
          <h2>No cards yet</h2>
          <p>Answer a prediction in a SQL, API, Linux or DSA lesson, reach a step that has Practice questions, or solve a task in a SQL, API or Linux lesson, and its card turns up here.</p>
          <Link className="btn primary" href="/">
            Go to the lessons
          </Link>
        </section>
      )}
      {data && !empty && (
        <>
          <section className="px-due">
            {total > 0 ? (
              <>
                <div>
                  <h2>Due today: {plural(total, "card", "cards")}</h2>
                  {data.fresh.length > 0 && <p>{data.fresh.length} new from lessons you&apos;ve reached</p>}
                </div>
                <button type="button" className="btn primary" onClick={() => setSession({ cards: [...data.due, ...data.fresh], countNew: true })}>
                  Start review
                </button>
              </>
            ) : (
              <>
                <div>
                  <h2>Nothing due today</h2>
                  {data.next && <p>Next card: {nextCardText(data.next, fixed ?? new Date())}</p>}
                </div>
                <button type="button" className="btn" onClick={() => setSession({ cards: data.cards.slice(0, ANYWAY_LIMIT), countNew: false })}>
                  Practise anyway
                </button>
              </>
            )}
          </section>
          {data.weakest && (
            <p className="px-weak">
              <span>
                Weakest topic: {data.weakest.topic} · {data.weakest.pct}%
              </span>
              <button type="button" className="btn sm" onClick={() => setSession({ cards: data.topicCards(data.weakest!.lessonId), countNew: false })}>
                Practise it
              </button>
            </p>
          )}
          {data.patternCards.length > 0 && (
            <section className="px-drill" aria-labelledby="px-drill">
              <div>
                <h2 id="px-drill">Spot the pattern</h2>
                <p>{plural(data.patternCards.length, "problem statement", "problem statements")} unlocked: read each one and pick the pattern it needs.</p>
              </div>
              {/* A fresh order every time, so the order can't be learned. */}
              <button type="button" className="btn" onClick={() => setSession({ cards: shuffled(data.patternCards), countNew: false })}>
                Practise spotting patterns
              </button>
            </section>
          )}
          {data.subjects.length > 0 && (
            <section className="px-mastery" aria-labelledby="px-mastery">
              <h2 id="px-mastery">Mastery</h2>
              {data.subjects.map((s) => (
                <details key={s.subject}>
                  <summary>
                    <span>{s.subject}</span>
                    <b>{s.pct}%</b>
                  </summary>
                  <ul>
                    {data.topics
                      .filter((t) => t.subject === s.subject)
                      .map((t) => (
                        <li key={t.topic}>
                          <span>{t.topic}</span>
                          <b>{t.pct}%</b>
                          <button type="button" className="btn sm" aria-label={`Practise ${t.topic}`} onClick={() => setSession({ cards: data.topicCards(t.lessonId), countNew: false })}>
                            Practise
                          </button>
                        </li>
                      ))}
                  </ul>
                </details>
              ))}
            </section>
          )}
        </>
      )}
    </main>
  );
}
