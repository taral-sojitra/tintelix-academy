import Link from "next/link";
import { BITS_CARD, dsaLessons, FIFTY, INPUT_SIZES, LEETCODE, leetcodeUrl, LISTS, lessonSummaries } from "@tintelix/content";
import { PatternCard } from "./PatternCard";

const order = new Map(lessonSummaries("dsa").map((l) => [l.id, l.order]));
const lessonOf = (slug: string) => dsaLessons.find((l) => l.slug === slug)!;
/** The step that explains a lesson's pattern: its first pattern step. */
const patternStep = (slug: string) => lessonOf(slug).steps.find((s) => s.part === "pattern")!;

/** The Tintelix 50: a table of problems, how many of the five lists hold each, and the lesson that teaches it. */
export function FiftyTable() {
  const title = (slug: string) => LEETCODE.find((p) => p.slug === slug)!.title;
  return (
    <>
      <p className="guide-note">
        Each problem appears in at least three of these five lists: {LISTS.join(", ")}. Every one is free on LeetCode. Only Container With Most Water and Implement Trie appear in all five.
      </p>
      <div className="fifty-wrap">
        <table className="fifty">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Problem</th>
              <th scope="col">Lists</th>
              <th scope="col">Learn it in</th>
            </tr>
          </thead>
          <tbody>
            {FIFTY.map((f, i) => {
              const l = f.lesson ? lessonOf(f.lesson) : null;
              return (
                <tr key={f.slug}>
                  <td className="n">{i + 1}</td>
                  <th scope="row">
                    <a href={leetcodeUrl(f.slug)} target="_blank" rel="noreferrer">
                      {title(f.slug)}
                    </a>
                  </th>
                  <td>
                    <span className="lists" title={f.lists.join(", ")}>
                      {f.lists.length} of 5
                    </span>
                  </td>
                  <td>
                    {l ? (
                      <Link href={`/dsa/${l.slug}#${patternStep(l.slug).id}`}>
                        {order.get(l.id)}. {l.topic}
                      </Link>
                    ) : (
                      <Link href="/dsa/patterns#bits">The bits card</Link>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** The pattern cheatsheet: the input-size table, every lesson's card, and the bits card. */
export function PatternsSheet() {
  const taught = dsaLessons.filter((l) => l.card);
  return (
    <>
      <section className="guide-sec" aria-labelledby="sizes-h">
        <h2 id="sizes-h">How big is n?</h2>
        <p className="guide-note">The input size tells you how fast the answer has to be, and so which patterns are worth trying.</p>
        <table className="sizes">
          <thead>
            <tr>
              <th scope="col">Input size n</th>
              <th scope="col">Fast enough</th>
              <th scope="col">What usually fits</th>
            </tr>
          </thead>
          <tbody>
            {INPUT_SIZES.map((r) => (
              <tr key={r.n}>
                <th scope="row">{r.n}</th>
                <td className="mono">{r.speed}</td>
                <td>{r.fits}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="guide-sec" aria-labelledby="cards-h">
        <h2 id="cards-h">Every pattern</h2>
        <div className="guide-cards">
          {taught.map((l) => (
            <div key={l.id} className="guide-card" id={l.slug}>
              <p className="eyebrow">
                <Link href={`/dsa/${l.slug}#spot`}>
                  Lesson {order.get(l.id)} · {l.title}
                </Link>
              </p>
              <PatternCard card={l.card!} title={l.topic} id={`card-${l.slug}`} />
            </div>
          ))}
          <div className="guide-card" id="bits">
            <p className="eyebrow">No lesson · for Counting Bits</p>
            <PatternCard card={BITS_CARD} title="Bit manipulation" id="card-bits" />
          </div>
        </div>
      </section>
    </>
  );
}
