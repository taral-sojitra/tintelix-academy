import Link from "next/link";
import type { Metadata } from "next";
import { pageMeta } from "../site";
import { DSA_PAGES, lessonSummaries, subjects } from "@tintelix/content";
import { Icon } from "../../ui/Icon";

export const metadata: Metadata = pageMeta({ title: "Cheatsheets", description: "One page per lesson: the idea, the numbers and the trap, to keep and come back to before an interview.", path: "/cheatsheets" });

const patterns = DSA_PAGES.find((p) => p.slug === "patterns")!;

/** Every open lesson's cheatsheet, by subject and module. A lesson shared between subjects is listed once, under its home. */
export default function CheatsheetsPage() {
  const groups = subjects
    .map((s) => ({ subject: s, lessons: lessonSummaries(s.id).filter((l) => l.available && l.home === s.id) }))
    .filter((g) => g.lessons.length > 0);
  return (
    <main className="page narrow sheets-index">
      <header className="page-head">
        <h1>Cheatsheets</h1>
        <p className="lead">One page per lesson: the idea, the numbers and the trap, to keep and come back to before an interview.</p>
      </header>
      {groups.map(({ subject, lessons }) => {
        const modules = [...new Set(lessons.map((l) => l.module))];
        return (
          <section key={subject.id} className="sheets-subject" aria-labelledby={`sheets-${subject.id}`}>
            <h2 id={`sheets-${subject.id}`}>{subject.title}</h2>
            {subject.id === "dsa" && (
              <Link className="guide-link" href={`/dsa/${patterns.slug}`}>
                <b>
                  <Icon name="sheet" /> {patterns.title}
                </b>
                <span>{patterns.blurb}</span>
              </Link>
            )}
            {modules.map((m) => (
              <div key={m} className="sheets-module">
                <h3>{m}</h3>
                <ul>
                  {lessons
                    .filter((l) => l.module === m)
                    .map((l) => (
                      <li key={l.id}>
                        <Link className="sheet-link" href={`${l.href}/cheatsheet`}>
                          <b>{l.topic}</b>
                          {l.title && <span>{l.title}</span>}
                        </Link>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </section>
        );
      })}
    </main>
  );
}
