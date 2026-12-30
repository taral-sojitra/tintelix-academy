"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { parseNumber } from "@tintelix/practice";
import type { Answer } from "@tintelix/schema";
import { Md } from "../sql/Md";
import type { SessionCard } from "./data";

/** An answered card: whether it was right, and what was given. */
export interface CardResult {
  correct: boolean;
  answer: Answer;
}

/** The items of an order question in a starting order that is never already right. */
function startOrder(items: string[], id: string): string[] {
  const seed = [...id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = (seed + i * 17) % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  if (out.every((x, i) => x === items[i])) out.push(out.shift()!);
  return out;
}

/** A seeded shuffle of 0..n-1: the same seed (a question and a day) always gives the same order. */
export function optionOrder(n: number, id: string): number[] {
  let seed = [...id].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 2654435761) >>> 0, 2166136261);
  const next = () => {
    // mulberry32
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Short units spoken in full; anything else is read as written. */
const SPOKEN: Record<string, string> = {
  "%": "percent",
  ms: "milliseconds",
  s: "seconds",
  GB: "gigabytes",
  "GB a second": "gigabytes a second",
  PB: "petabytes",
  Tbps: "terabits per second",
  "Mbit/s": "megabits a second",
  "a second": "per second",
};

/** The number box's label, as a screen reader says it: "Your answer (milliseconds)". */
export function answerLabel(unit?: string): string {
  return unit ? `Your answer (${SPOKEN[unit] ?? unit})` : "Your answer";
}

/** The right answer, in words, for "Not quite". */
function rightAnswer(card: SessionCard): string {
  const c = card.content;
  if (c.kind === "prediction") return c.prediction.options[c.prediction.answer]!;
  if (c.kind === "dsa") return c.dsa.options[c.dsa.answer]!;
  if (c.kind === "task") return c.task.task.solution;
  const q = c.question;
  if (q.type === "choice" || q.type === "pattern") return q.options[q.answer]!;
  if (q.type === "tradeoff") return q.options[q.answer]!.text;
  if (q.type === "number") return `${q.answer.toLocaleString("en-US")}${q.unit ? `${q.unit === "%" ? "" : " "}${q.unit}` : ""}`;
  return q.items.join(" → ");
}

/** One card: its question and answer controls, then, once answered, the verdict and why. */
export function QuestionCard({ card, day, result, onAnswer }: { card: SessionCard; day: string; result: CardResult | null; onAnswer: (a: Answer) => void }) {
  const c = card.content;
  const q = c.kind === "question" ? c.question : null;
  const [typed, setTyped] = useState("");
  const [notNumber, setNotNumber] = useState(false);
  const [order, setOrder] = useState<string[]>(() => (q?.type === "order" ? startOrder(q.items, q.id) : []));
  const answered = result !== null;
  const options = c.kind === "prediction" ? c.prediction.options : q?.type === "choice" || q?.type === "pattern" ? q.options : q?.type === "tradeoff" ? q.options.map((o) => o.text) : null;
  // Bank questions show their options shuffled (the same way all day for one question); a lesson prediction keeps
  // its lesson's order. Answers are still given as the option's index in the question.
  // Seeded by the question and the day, so it changes between reviews; held for the card's life, so it never moves
  // under a learner, even at midnight.
  const [shown] = useState(() => (options ? (q ? optionOrder(options.length, `${q.id}:${day}`) : options.map((_, i) => i)) : []));
  /** A trade-off explains every option below the verdict instead. */
  const why = c.kind === "prediction" ? c.prediction.why : q?.type === "pattern" ? `**The signal:** ${q.signal}` : q && q.type !== "tradeoff" ? q.why : "";
  const move = (i: number, by: number) => setOrder((o) => {
    const next = [...o];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    return next;
  });
  // A card is shown in place of the button that was pressed (Start review, Next), so it takes the focus.
  const root = useRef<HTMLElement>(null);
  useEffect(() => root.current?.focus(), []);
  // Answering disables the control that had the focus, so the verdict takes it and a screen reader reads it out.
  const verdict = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (answered) verdict.current?.focus();
  }, [answered]);
  const submitNumber = (e: FormEvent) => {
    e.preventDefault();
    if (typed.trim() === "") return;
    // Something that isn't a number is a slip, not a wrong answer: ask again and record nothing.
    if (parseNumber(typed, q?.type === "number" ? q.unit : undefined) === null) setNotNumber(true);
    else onAnswer(typed);
  };
  return (
    <article ref={root} tabIndex={-1} className={`px-card${answered ? (result.correct ? " right" : " wrong") : ""}`}>
      {/* A pattern card's topic is its answer, so its eyebrow names the drill instead. */}
      <span className="eyebrow">
        {card.subject} · {q?.type === "pattern" ? "Spot the pattern" : card.topic}
      </span>
      {c.kind === "prediction" && (
        <>
          <h3>{c.prediction.title}</h3>
          <p className="px-body">
            <Md text={c.prediction.body} />
          </p>
          <pre className="px-code">
            <code>{c.prediction.code}</code>
          </pre>
        </>
      )}
      <p className="px-q">
        <Md text={c.kind === "prediction" ? c.prediction.ask : q!.prompt} />
      </p>
      {options && (
        <div className="px-opts">
          {shown.map((i) => options[i]!).map((o, k) => (
            <button key={o} type="button" className={`btn${answered && rightAnswer(card) === o ? " ans" : ""}${answered && result.answer === shown[k] && !result.correct ? " miss" : ""}`} disabled={answered} onClick={() => onAnswer(shown[k]!)}>
              {o}
            </button>
          ))}
        </div>
      )}
      {q?.type === "number" && (
        <form className="px-number" onSubmit={submitNumber}>
          <input
            type="text"
            inputMode="decimal"
            aria-label={answerLabel(q.unit)}
            aria-invalid={notNumber || undefined}
            aria-describedby={notNumber ? `${card.id}-hint` : undefined}
            value={typed}
            disabled={answered}
            onChange={(e) => {
              setTyped(e.target.value);
              setNotNumber(false);
            }}
          />
          {q.unit && <span>{q.unit}</span>}
          <button type="submit" className="btn primary" disabled={answered || typed.trim() === ""}>
            Check
          </button>
          {notNumber && (
            <p id={`${card.id}-hint`} className="px-hint" role="alert">
              Type a number, like 1,000.
            </p>
          )}
        </form>
      )}
      {q?.type === "order" && (
        <div className="px-order">
          <ol>
            {order.map((item, i) => (
              <li key={item}>
                <span>{item}</span>
                <button type="button" className="btn sm" aria-label={`Move ${item} up`} disabled={answered || i === 0} onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button type="button" className="btn sm" aria-label={`Move ${item} down`} disabled={answered || i === order.length - 1} onClick={() => move(i, 1)}>
                  ↓
                </button>
              </li>
            ))}
          </ol>
          <button type="button" className="btn primary" disabled={answered} onClick={() => onAnswer(order)}>
            Check
          </button>
        </div>
      )}
      {answered && (
        <div className="px-feedback">
          <p ref={verdict} tabIndex={-1} className="px-verdict">
            <b>{result.correct ? "Right." : `Not quite: it's ${rightAnswer(card)}.`}</b> <Md text={why} />
          </p>
          {q?.type === "tradeoff" && (
            <ul className="px-whys">
              {shown.map((i) => (
                <li key={q.options[i]!.text} className={i === q.answer ? "best" : undefined}>
                  <b>{q.options[i]!.text}:</b> <Md text={q.options[i]!.why} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}
