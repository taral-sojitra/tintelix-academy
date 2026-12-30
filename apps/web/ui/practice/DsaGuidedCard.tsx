"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getDsaLesson, leetcodeUrl } from "@tintelix/content";
import { parseListing, trace } from "@tintelix/dsa";
import type { Store } from "@tintelix/store";
import type { Lang } from "../dsa/CodePanel";
import type { SessionCard } from "./data";
import { literal } from "./literal";
import { optionOrder } from "./order";
import type { CardResult } from "./QuestionCard";
import { RunPlayer } from "./RunPlayer";
import { useTaskCardFocus } from "./TaskParts";

/** Lesson 1's six steps, as the guided solve's seven checkpoints. */
export const STEP_NAMES = ["Restate", "Clarify", "Examples", "Brute force", "Pattern", "Code", "Test"] as const;
const LANGS: { id: Lang; label: string }[] = [
  { id: "ts", label: "TypeScript" },
  { id: "py", label: "Python" },
];
/** Lines of code shown either side of the block to put in order. */
const AROUND = 3;

const withStop = (text: string) => (/[.?!]$/.test(text) ? text : `${text}.`);
const names = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? "");

/**
 * A guided solve: the lesson's own problem through lesson 1's six steps, as seven checkpoints answered one at a time,
 * each with its feedback and why. The code checkpoint shuffles a block of the lesson's code to put back in order; the
 * test plays the lesson's run on a small example. The card marks itself: right for spaced review only when all seven
 * are right. ReviewSession loads this file only when a guided solve comes up.
 */
export default function DsaGuidedCard({
  card,
  store,
  day,
  result,
  onDone,
}: {
  card: SessionCard;
  store: Store;
  /** Seeds the options' order with the card, as bank questions are. */
  day: string;
  result: CardResult | null;
  /** Called once, with the mark and the seven answers, when the last checkpoint is answered. */
  onDone: (correct: boolean, answers: string[]) => void;
  /** For the stand-in ReviewSession shows when this card's code can't load. */
  onSkip?: () => void;
}) {
  if (card.content.kind !== "guided") throw new Error(`DsaGuidedCard needs a guided solve, not ${card.content.kind}`);
  const c = card.content.guided;
  const lesson = getDsaLesson(c.slug)!;

  // The learner's language, as the lesson pages keep it.
  const [lang, setLang] = useState<Lang>("ts");
  useEffect(() => {
    let live = true;
    void store.getPref<string>("dsa.lang", "ts").then((l) => live && setLang(l === "py" ? "py" : "ts"));
    return () => {
      live = false;
    };
  }, [store]);
  const chooseLang = (l: Lang) => {
    setLang(l);
    void store.setPref("dsa.lang", l);
  };

  // Every option list is shuffled by card and day, as bank options are; written answers are listed first.
  const [shuffled] = useState(() => {
    const seed = (part: string, n: number) => optionOrder(n, `${card.id}:${day}:${part}`);
    return { restate: seed("restate", 3), clarify: seed("clarify", 4), edge: seed("edge", c.edge.options.length), brute: seed("brute", 4), pattern: seed("pattern", 4), test: seed("test", c.test.options.length) };
  });
  // The code block starts in an order of its own, never one that already works, per language.
  const accepted = (l: Lang) => {
    const n = c.code[l].to - c.code[l].from + 1;
    return [Array.from({ length: n }, (_, i) => i), ...c.code[l].also].map((o) => o.join(","));
  };
  const startOrder = (l: Lang) => {
    let o = optionOrder(c.code[l].to - c.code[l].from + 1, `${card.id}:${day}:code:${l}`);
    for (let k = 0; accepted(l).includes(o.join(",")) && k < o.length; k++) o = [...o.slice(1), o[0]!];
    return o;
  };
  const [orders, setOrders] = useState<Partial<Record<Lang, number[]>>>({});
  const order = orders[lang] ?? startOrder(lang);

  const [step, setStep] = useState(0);
  const [given, setGiven] = useState<(string | null)[]>(Array(7).fill(null));
  const [rights, setRights] = useState<boolean[]>([]);
  const [picks, setPicks] = useState<number[]>([]);
  const answered = given[step] !== null;
  const answer = (k: number, value: string, right: boolean) => {
    const g = given.map((x, i) => (i === k ? value : x));
    const r = Array.from({ length: 7 }, (_, i) => (i === k ? right : rights[i]!));
    setGiven(g);
    setRights(r);
    if (k === 6) onDone(r.every(Boolean), g as string[]);
  };

  const { root } = useTaskCardFocus(result);
  const verdict = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLParagraphElement>(null);
  const mounted = useRef(false);
  // Focus follows the card: to each verdict as it's given, and to each new step's heading.
  useEffect(() => {
    if (answered) verdict.current?.focus();
  }, [answered]);
  useEffect(() => {
    if (mounted.current) heading.current?.focus();
    mounted.current = true;
  }, [step]);

  const testRun = useMemo(() => trace(c.algo, structuredClone(c.test.input)), [c]);
  const listing = useMemo(() => parseListing(c.listings[lang], lang), [c, lang]);

  /** A checkpoint of one choice: options in their shuffled order, the right one at `right`. */
  const choice = (k: number, ask: ReactNode, labels: string[], seq: number[], right: number) => (
    <>
      <p className="px-guided-ask">{ask}</p>
      <div className="px-opts">
        {seq.map((i) => (
          <button
            key={i}
            type="button"
            className={`btn${answered && i === right ? " ans" : ""}${answered && given[k] === String(i) && i !== right ? " miss" : ""}`}
            disabled={answered}
            onClick={() => answer(k, String(i), i === right)}
          >
            {labels[i]}
          </button>
        ))}
      </div>
    </>
  );
  const values = (vs: unknown[]) => vs.map((v) => literal(v, lang));

  const [givenLang, givenOrder] = given[5]?.split(":") ?? [];
  // Once answered, the code keeps the language it was given in, whatever language is shown after.
  const codeLang: Lang = step === 5 && answered && (givenLang === "ts" || givenLang === "py") ? givenLang : lang;
  const code = c.code[codeLang];
  const block = code.lines.slice(code.from - 1, code.to);
  const move = (k: number, by: number) => {
    const o = [...order];
    [o[k], o[k + by]] = [o[k + by]!, o[k]!];
    setOrders({ ...orders, [lang]: o });
  };
  const codeLine = (n: number) => (
    <li key={n} data-n={n}>
      <code>{code.lines[n - 1] || " "}</code>
    </li>
  );

  const verdictFor = (k: number): ReactNode => {
    const right = rights[k];
    if (k === 0) return [right ? "Right." : withStop(`Not quite: ${c.restate.options[c.restate.answer]}`), c.restate.why];
    if (k === 1) return [right ? "Right." : "Not quite.", `${right ? "" : `The two that matter: ${c.clarify.answer.map((a) => withStop(c.clarify.options[a]!)).join(" ")} `}${c.clarify.why}`];
    if (k === 2) return [right ? "Right." : `Not quite: it's ${literal(c.edge.options[0], lang)}.`, c.edge.why];
    if (k === 3) return [right ? "Right." : `Not quite: it's ${c.brute.options[c.brute.answer]}.`, c.brute.why];
    if (k === 4) return [right ? "Right." : `Not quite: it's ${c.pattern.options[0]}.`, c.pattern.why];
    if (k === 5) {
      const lessons = givenOrder !== block.map((_, i) => i).join(",");
      return [right ? (lessons ? "Right: this order works too." : "Right.") : "Not quite.", right && !lessons ? "" : `The lesson's order:`];
    }
    return [right ? "Right." : `Not quite: it's ${literal(c.test.options[0], lang)}.`, ""];
  };
  const [bold, why] = answered ? (verdictFor(step) as [string, string]) : ["", ""];
  const missed = rights.flatMap((r, i) => (r ? [] : [STEP_NAMES[i]!]));
  const done = given[6] !== null;

  return (
    <article ref={root} tabIndex={-1} className={`px-card px-dsa px-guided${done ? (rights.every(Boolean) ? " right" : " wrong") : ""}`} aria-label="Guided solve card">
      <div className="px-guided-head">
        <span className="eyebrow">
          {card.subject} · {card.topic}
        </span>
        <div className="seg" role="group" aria-label="Language">
          {LANGS.map((l) => (
            <button key={l.id} type="button" className={lang === l.id ? "on" : ""} aria-pressed={lang === l.id} onClick={() => chooseLang(l.id)}>
              {l.label}
            </button>
          ))}
        </div>
      </div>
      <h3>Guided solve: {c.problem.title}</h3>
      <p className="px-q">{c.prompt}</p>
      <p ref={heading} tabIndex={-1} className="px-guided-step" role="heading" aria-level={4}>
        Step {step + 1} of 7: {STEP_NAMES[step]}
      </p>

      {step === 0 && choice(0, "Which says the problem back correctly?", c.restate.options, shuffled.restate, c.restate.answer)}
      {step === 1 && (
        <>
          <p className="px-guided-ask">Which two questions change how you'd solve it? Pick two.</p>
          <div className="px-opts">
            {shuffled.clarify.map((i) => (
              <button
                key={i}
                type="button"
                aria-pressed={picks.includes(i)}
                className={`btn${picks.includes(i) ? " on" : ""}${answered && c.clarify.answer.includes(i) ? " ans" : ""}${answered && picks.includes(i) && !c.clarify.answer.includes(i) ? " miss" : ""}`}
                disabled={answered}
                onClick={() => setPicks(picks.includes(i) ? picks.filter((p) => p !== i) : [...picks, i])}
              >
                {c.clarify.options[i]}
              </button>
            ))}
          </div>
          {!answered && (
            <button
              type="button"
              className="btn primary"
              disabled={picks.length !== 2}
              onClick={() => {
                const got = [...picks].sort((a, b) => a - b);
                answer(1, got.join(","), got.join(",") === [...c.clarify.answer].sort((a, b) => a - b).join(","));
              }}
            >
              Check
            </button>
          )}
        </>
      )}
      {step === 2 && choice(2, <>What should it return for {c.edge.label}?</>, values(c.edge.options), shuffled.edge, 0)}
      {step === 3 && (
        <>
          <p className="px-guided-approach">The brute force: {c.brute.approach}</p>
          {choice(3, "Start with the brute force: how slow is it?", c.brute.options, shuffled.brute, c.brute.answer)}
        </>
      )}
      {step === 4 && choice(4, "Which pattern beats it?", c.pattern.options, shuffled.pattern, 0)}
      {step === 5 && (
        <>
          <p className="px-guided-ask">Put the marked lines back in order.</p>
          <section className="dsa-code px-guided-code" aria-label="Code">
            <ol className="px-guided-fixed">{Array.from({ length: Math.min(AROUND, code.from - 1) }, (_, k) => codeLine(code.from - Math.min(AROUND, code.from - 1) + k))}</ol>
            <ol className="px-guided-block" aria-label="The marked lines, to put in order">
              {(answered ? givenOrder!.split(",").map(Number) : order).map((i, k, all) => (
                <li key={i} data-i={i} data-n={code.from + k}>
                  <code>{block[i]}</code>
                  <span className="px-guided-moves">
                    <button type="button" className="px-up" aria-label={`Move up: ${block[i]!.trim()}`} disabled={answered || k === 0} onClick={() => move(k, -1)}>
                      ↑
                    </button>
                    <button type="button" className="px-down" aria-label={`Move down: ${block[i]!.trim()}`} disabled={answered || k === all.length - 1} onClick={() => move(k, 1)}>
                      ↓
                    </button>
                  </span>
                </li>
              ))}
            </ol>
            <ol className="px-guided-fixed">{Array.from({ length: Math.min(AROUND, code.lines.length - code.to) }, (_, k) => codeLine(code.to + 1 + k))}</ol>
          </section>
          {!answered && (
            <button type="button" className="btn primary" onClick={() => answer(5, `${lang}:${order.join(",")}`, accepted(lang).includes(order.join(",")))}>
              Check
            </button>
          )}
        </>
      )}
      {step === 6 && choice(6, <>Trace it: what does it return for {c.test.label}?</>, values(c.test.options), shuffled.test, 0)}

      {answered && (
        <div ref={verdict} tabIndex={-1} className={`px-verdict ${rights[step] ? "is-right" : "is-wrong"}`}>
          <b>{bold}</b> {why}
          {step === 5 && why && (
            <pre className="px-guided-right">
              <code>{block.join("\n")}</code>
            </pre>
          )}
        </div>
      )}
      {answered && step < 6 && (
        <div className="px-next">
          <button type="button" className="btn primary" onClick={() => setStep(step + 1)}>
            Next step
          </button>
        </div>
      )}
      {done && (
        <>
          {/* Straight after the last verdict, and announced, so the result is heard before the run. */}
          <div className="px-guided-end" role="status">
            <p>
              <b>
                {7 - missed.length} of 7 right{missed.length ? `: you missed ${names(missed)}.` : "."}
              </b>
            </p>
            <p>
              {c.problem.related ? "Now try a related problem on LeetCode:" : "Now solve it on LeetCode:"}{" "}
              <a href={leetcodeUrl(c.problem.slug)} target="_blank" rel="noreferrer">
                {c.problem.title}
              </a>
            </p>
          </div>
          <RunPlayer
            frames={testRun.frames}
            start={0}
            counter={lesson.counter}
            listing={listing}
            lang={lang}
            onLang={chooseLang}
            eyebrow="Watch it run"
            className="px-guided-run"
            endClassName="px-run-end"
            label="The test's run"
            end={
              <>
                It returns <code>{literal(testRun.result, lang)}</code>.
              </>
            }
          />
        </>
      )}
    </article>
  );
}
