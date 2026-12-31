"use client";

import Link from "next/link";
import { useState } from "react";
import { WHICH_PATTERN, WHICH_PATTERN_START, type Answer, type PatternQuestion } from "@tintelix/content/light";
import type { PatternEnd } from "./patternEnds";
import { Icon } from "../Icon";
import { PatternCard } from "./PatternCard";

const byId = new Map(WHICH_PATTERN.map((q) => [q.id, q]));

/** "Which pattern?": one yes/no question at a time; the answers so far stay on screen and can be changed. */
export function WhichPattern({ ends }: { ends: Record<string, PatternEnd> }) {
  const [answers, setAnswers] = useState<{ id: string; yes: boolean }[]>([]);
  let at: Answer = WHICH_PATTERN_START;
  for (const a of answers) {
    const asked: PatternQuestion = byId.get(at as string)!;
    at = a.yes ? asked.yes : asked.no;
  }
  const answer = (yes: boolean) => setAnswers((xs) => [...xs, { id: at as string, yes }]);
  const done = typeof at !== "string" ? at : null;
  const q = typeof at === "string" ? byId.get(at)! : null;
  const lesson = done ? ends[done.lesson] : undefined;
  const step = lesson && done ? lesson.steps[done.step] : undefined;
  return (
    <div className="which">
      {answers.length > 0 && (
        <ol className="which-trail" aria-label="Your answers so far">
          {answers.map((a, i) => (
            <li key={a.id}>
              <span>{byId.get(a.id)!.ask}</span>
              <b>{a.yes ? "Yes" : "No"}</b>
              <button type="button" className="btn ghost sm which-change" onClick={() => setAnswers((xs) => xs.slice(0, i))} aria-label={`Change your answer to: ${byId.get(a.id)!.ask}`}>
                <Icon name="replay" />
                <span className="lbl">Change</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {q && (
        <section className="which-q" aria-live="polite">
          <p className="eyebrow">
            Question {answers.length + 1}
          </p>
          <h2>{q.ask}</h2>
          {q.hint && <p className="which-hint">{q.hint}</p>}
          <div className="which-btns">
            <button type="button" className="btn primary" onClick={() => answer(true)}>
              Yes
            </button>
            <button type="button" className="btn" onClick={() => answer(false)}>
              No
            </button>
          </div>
        </section>
      )}
      {lesson && step && (
        <section className="which-a" aria-live="polite">
          <p className="eyebrow">
            <Icon name="target" /> Reach for
          </p>
          <h2>{lesson.topic}</h2>
          <p>
            Lesson: <b>{lesson.title}</b>
          </p>
          {step.part === "breaks" && <p>Its “breaks” step shows why the usual tool fails here, and what to use instead.</p>}
          {lesson.card && <PatternCard card={lesson.card} title={`When to reach for ${lesson.topic.toLowerCase()}`} />}
          <div className="which-btns">
            <Link className="btn primary" href={`/dsa/${lesson.slug}#${step.id}`}>
              Open “{step.title}” <Icon name="arrowRight" />
            </Link>
            <button type="button" className="btn" onClick={() => setAnswers([])}>
              Start again
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
