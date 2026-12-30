"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { workerClient, type SqlClient } from "../sql/client";
import type { Answer } from "@tintelix/schema";
import type { Store } from "@tintelix/store";
import { answerCard, isRight, loadPractice, nextCardText, type SessionCard } from "./data";
import { dayKey } from "./due";
import { makeEngines, type Engines } from "./engines";
import { QuestionCard, type CardResult } from "./QuestionCard";
import { ApiTaskCard } from "./ApiTaskCard";
import { LinuxTaskCard } from "./LinuxTaskCard";
import { SqlTaskCard } from "./SqlTaskCard";

/** A DSA prediction card brings the structure scene, the tracer and the lessons' algorithms: loaded only when one comes up. */
const DsaFrameCard = dynamic(() => import("./DsaFrameCard").catch(() => ({ default: DsaCardFailed })), {
  ssr: false,
  loading: () => (
    <p className="px-card px-loading" role="status">
      Loading the run…
    </p>
  ),
});

/** A Find the bug card brings the same: the tracer, the structure scene and its buggy run, loaded only when one comes up. */
const DsaBugCard = dynamic(() => import("./DsaBugCard").catch(() => ({ default: DsaCardFailed })), {
  ssr: false,
  loading: () => (
    <p className="px-card px-loading" role="status">
      Loading the code…
    </p>
  ),
});

/** A guided solve brings the tracer, the structure scene and its checkpoints, loaded only when one comes up. */
const DsaGuidedCard = dynamic(() => import("./DsaGuidedCard").catch(() => ({ default: DsaCardFailed })), {
  ssr: false,
  loading: () => (
    <p className="px-card px-loading" role="status">
      Loading the guided solve…
    </p>
  ),
});

/** In place of a DSA card whose code didn't load (offline, or a deploy replaced it): skipping marks nothing. */
function DsaCardFailed({ onSkip }: { onSkip?: () => void }) {
  return (
    <article className="px-card px-failed" aria-label="Card that couldn't load">
      <p className="px-q">This card couldn&apos;t load. Check your connection, or skip it for now.</p>
      <div className="px-next">
        <button type="button" className="btn" onClick={onSkip}>
          Skip this card
        </button>
      </div>
    </article>
  );
}

/** A task subject with no card: never at runtime, and a type error once a new subject joins TaskCardContent. */
function unhandled(task: never): never {
  throw new Error(`No card for task ${JSON.stringify(task)}`);
}

/**
 * A review session over a list fixed when it starts: one card at a time, marked at once, then the verdict, the
 * explanation and a link to the lesson step; at the end, how many were right.
 */
export function ReviewSession({
  cards,
  store,
  now = () => new Date(),
  onExit,
  countNew = false,
  makeSqlClient = workerClient,
}: {
  cards: SessionCard[];
  store: Store;
  now?: () => Date;
  onExit: () => void;
  countNew?: boolean;
  makeSqlClient?: () => SqlClient;
}) {
  const [at, setAt] = useState(0);
  const [result, setResult] = useState<CardResult | null>(null);
  const [right, setRight] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [done, setDone] = useState(false);
  const shownAt = useRef(Date.now());
  /** The session's saves, one after another, so the end screen can wait for them. */
  const saves = useRef<Promise<unknown>>(Promise.resolve());
  const card = cards[at];
  // Task cards' engines: one set for the session, a database started only when a task card needs one, and stopped
  // when the session ends or the page goes (the set stays usable, so StrictMode's remount starts afresh).
  const [engines] = useState<Engines>(() => makeEngines(makeSqlClient));
  const ended = done || !card;
  /** Set once the session ends: a run that finishes after that marks nothing. */
  const over = useRef(false);
  over.current = ended;
  useEffect(() => {
    if (ended) engines.dispose();
  }, [ended, engines]);
  useEffect(() => () => engines.dispose(), [engines]);

  if (done || !card) return <SessionEnd right={right} answered={answered} left={cards.length - answered} saved={saves.current} store={store} now={now} onExit={onExit} />;

  /** A task card's content, which picks the card that runs it. */
  const task = card.content.kind === "task" ? card.content.task : null;

  const answer = (a: Answer, given?: boolean) => {
    if (over.current) return;
    const correct = given ?? isRight(card, a);
    setResult({ correct, answer: a });
    setAnswered((n) => n + 1);
    if (correct) setRight((r) => r + 1);
    const ms = Date.now() - shownAt.current;
    const when = now();
    saves.current = saves.current.then(() => answerCard(store, card, a, ms, when, countNew, correct)).catch(() => undefined);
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
        <h2 className="px-count">
          Card {at + 1} of {cards.length}
        </h2>
        <button type="button" className="btn sm" onClick={() => setDone(true)}>
          End session
        </button>
      </div>
      {card.content.kind === "dsa" ? (
        <DsaFrameCard key={card.id} card={card} store={store} day={dayKey(now())} result={result} onAnswer={answer} onSkip={next} />
      ) : card.content.kind === "bug" ? (
        <DsaBugCard key={card.id} card={card} store={store} result={result} onAnswer={answer} onSkip={next} />
      ) : card.content.kind === "guided" ? (
        <DsaGuidedCard key={card.id} card={card} store={store} day={dayKey(now())} result={result} onDone={(correct, answers) => answer(answers, correct)} onSkip={next} />
      ) : task?.subject === "sql" ? (
        <SqlTaskCard key={card.id} content={task} engines={engines} result={result} onResult={(correct, sql) => answer(sql, correct)} />
      ) : task?.subject === "api" ? (
        <ApiTaskCard key={card.id} content={task} result={result} onResult={(correct, request) => answer(request, correct)} />
      ) : task?.subject === "linux" ? (
        <LinuxTaskCard key={card.id} content={task} result={result} onResult={(correct, command) => answer(command, correct)} />
      ) : task ? (
        unhandled(task)
      ) : (
        <QuestionCard key={card.id} card={card} day={dayKey(now())} result={result} onAnswer={answer} />
      )}
      {!result && card.content.kind === "task" && (
        <div className="px-next">
          {/* The database may not start, or a learner may just want to move on: skipping marks nothing, and the card stays due. */}
          <button type="button" className="btn" onClick={next}>
            Skip this card
          </button>
        </div>
      )}
      {result && (
        <div className="px-next">
          <Link className="btn" href={card.href}>
            {card.content.kind === "task" ? "Go to the lesson task" : "Go to the lesson step"}
          </Link>
          <button type="button" className="btn primary" onClick={next}>
            {at + 1 >= cards.length ? "Finish" : "Next"}
          </button>
        </div>
      )}
    </section>
  );
}

/** The end of a session: the score, what stays due, and when the next card is due once the saves are in. */
function SessionEnd({ right, answered, left, saved, store, now, onExit }: { right: number; answered: number; left: number; saved: Promise<unknown>; store: Store; now: () => Date; onExit: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [next, setNext] = useState<Date | null>(null);
  const [stillDue, setStillDue] = useState(0);
  useEffect(() => {
    heading.current?.focus();
    let live = true;
    void saved
      .then(() => loadPractice(store, now()))
      .then((d) => {
        if (!live) return;
        setNext(d.next);
        setStillDue(d.due.length + d.fresh.length);
      });
    return () => {
      live = false;
    };
    // Read once, when the session ends.
  }, []);
  return (
    <section className="px-end">
      <h2 ref={heading} tabIndex={-1}>
        {answered === 0 ? "No cards answered." : `You got ${right} of ${answered} right.`}
      </h2>
      {answered > 0 && <p>Wrong answers come back tomorrow; right ones in a few days.</p>}
      {left > 0 && <p>{left === 1 ? "1 card wasn't answered: it stays due." : `${left} cards weren't answered: they stay due.`}</p>}
      {stillDue > 0 ? <p>Still due today: {stillDue === 1 ? "1 card" : `${stillDue} cards`}</p> : next && <p>Next card: {nextCardText(next, now())}</p>}
      <Link className="btn primary" href="/practice" onClick={onExit}>
        Back to Practice
      </Link>
    </section>
  );
}
