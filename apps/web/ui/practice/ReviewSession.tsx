"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { Answer } from "@tintelix/schema";
import type { Store } from "@tintelix/store";
import { answerCard, isRight, type SessionCard } from "./data";
import { QuestionCard, type CardResult } from "./QuestionCard";

/**
 * A review session over a list fixed when it starts: one card at a time, marked at once, then the verdict, the
 * explanation and a link to the lesson step; at the end, how many were right.
 */
export function ReviewSession({ cards, store, now = () => new Date(), onExit, countNew = false }: { cards: SessionCard[]; store: Store; now?: () => Date; onExit: () => void; countNew?: boolean }) {
  const [at, setAt] = useState(0);
  const [result, setResult] = useState<CardResult | null>(null);
  const [right, setRight] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [done, setDone] = useState(false);
  const shownAt = useRef(Date.now());
  const card = cards[at];

  if (done || !card) {
    const left = cards.length - answered;
    return (
      <section className="px-end">
        <h2>{answered === 0 ? "No cards answered." : `You got ${right} of ${answered} right.`}</h2>
        {answered > 0 && <p>Wrong answers come back tomorrow; right ones in a few days.</p>}
        {left > 0 && <p>{left === 1 ? "1 card wasn't answered: it stays due." : `${left} cards weren't answered: they stay due.`}</p>}
        <Link className="btn primary" href="/practice" onClick={onExit}>
          Back to Practice
        </Link>
      </section>
    );
  }

  const answer = (a: Answer) => {
    const correct = isRight(card, a);
    setResult({ correct, answer: a });
    setAnswered((n) => n + 1);
    if (correct) setRight((r) => r + 1);
    void answerCard(store, card, a, Date.now() - shownAt.current, now(), countNew);
  };
  const next = () => {
    if (at + 1 >= cards.length) setDone(true);
    else {
      setAt(at + 1);
      setResult(null);
      shownAt.current = Date.now();
    }
  };

  return (
    <section className="px-session" aria-label="Review session">
      <div className="px-bar">
        <span>
          {at + 1} of {cards.length}
        </span>
        <button type="button" className="btn sm" onClick={() => setDone(true)}>
          End session
        </button>
      </div>
      <QuestionCard key={card.id} card={card} result={result} onAnswer={answer} />
      {result && (
        <div className="px-next">
          <Link className="btn" href={card.href}>
            Go to the lesson step
          </Link>
          <button type="button" className="btn primary" onClick={next}>
            {at + 1 >= cards.length ? "Finish" : "Next"}
          </button>
        </div>
      )}
    </section>
  );
}
