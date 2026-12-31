import Link from "next/link";
import type { Metadata } from "next";
import { NOT_FOUND, pageMeta } from "../../site";
import { notFound } from "next/navigation";
import { apiLessons, DSA_PAGES, dsaLessons, getApiLesson, getDsaLesson, getLesson, getLinuxLesson, getSqlLesson, getSubject, isDsaPage, lessonFacts, lessonSummaries, lessons, linuxLessons, sqlLessons } from "@tintelix/content";
import { Icon } from "../../../ui/Icon";
import { LessonList } from "../../../ui/lesson/LessonList";
import { LessonPlayer } from "../../../ui/lesson/LessonPlayer";
import { DsaLessonView } from "../../../ui/dsa/DsaLessonView";
import { FiftyTable, PatternsSheet } from "../../../ui/dsa/DsaGuides";
import { WhichPattern } from "../../../ui/dsa/WhichPattern";
import { SqlLessonView } from "../../../ui/sql/SqlLessonView";
import { ApiLessonView } from "../../../ui/api/ApiLessonView";
import { ShellLessonView } from "../../../ui/shell/ShellLessonView";
import "../../../ui/lesson/lesson.css";
import "../../../ui/sql/sql.css";
import "../../../ui/dsa/dsa.css";
import "../../../ui/api/api.css";
import "../../../ui/shell/shell.css";

export const dynamicParams = false;

export function generateStaticParams() {
  return [...[...lessons, ...sqlLessons, ...apiLessons, ...linuxLessons, ...dsaLessons].map((l) => ({ subject: l.home, slug: l.slug })), ...DSA_PAGES.map((p) => ({ subject: "dsa", slug: p.slug }))];
}

type Params = Promise<{ subject: string; slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { subject, slug } = await params;
  const page = subject === "dsa" ? DSA_PAGES.find((p) => p.slug === slug) : undefined;
  const path = `/${subject}/${slug}`;
  if (page) return pageMeta({ title: `${page.title} (DSA)`, description: page.blurb, path, ownCard: true });
  const lesson = lessonFacts(subject, slug);
  return lesson ? pageMeta({ title: `${lesson.title} (${lesson.topic})`, description: lesson.promise, path, ownCard: true }) : NOT_FOUND;
}

export default async function LessonPage({ params }: { params: Params }) {
  const { subject: subjectId, slug } = await params;
  if (subjectId === "dsa" && isDsaPage(slug)) return <DsaGuidePage slug={slug} />;
  const sqlLesson = subjectId === "sql" ? getSqlLesson(slug) : undefined;
  const apiLesson = subjectId === "apis" ? getApiLesson(slug) : undefined;
  const linuxLesson = subjectId === "linux" ? getLinuxLesson(slug) : undefined;
  const dsaLesson = subjectId === "dsa" ? getDsaLesson(slug) : undefined;
  const lesson = sqlLesson ?? apiLesson ?? linuxLesson ?? dsaLesson ?? getLesson(subjectId, slug);
  const subject = getSubject(subjectId);
  if (!lesson || !subject) notFound();
  const all = lessonSummaries(subjectId);
  const me = all.find((l) => l.id === lesson.id)!;
  return (
    <div className={`lesson-page${sqlLesson ? " sql-page" : ""}${apiLesson ? " sql-page api-page" : ""}${linuxLesson ? " sql-page api-page shell-page" : ""}${dsaLesson ? " dsa-page" : ""}`}>
      <LessonList subject={subjectId} title={subject.title} lessons={all} current={lesson.id} />
      <main className="lesson-content">
        <header className="lesson-head">
          <nav className="crumb" aria-label="Breadcrumb">
            <Link href={`/${subjectId}`}>{subject.title}</Link>
            <Icon name="arrowRight" />
            <span>{me.module}</span>
            <Icon name="arrowRight" />
            <span>
              Lesson {me.order} of {all.length} · {lesson.minutes} min
            </span>
          </nav>
          <div className="title-row">
            <span className="topic-tag">{lesson.topic}</span>
            <h1>{lesson.title}</h1>
            <Link className="btn sm sheet-link" href={`/${subjectId}/${slug}/cheatsheet`}>
              <Icon name="sheet" />
              Cheatsheet
            </Link>
          </div>
          <p className="promise">{lesson.promise}</p>
        </header>
        {sqlLesson ? <SqlLessonView key={lesson.id} slug={slug} /> : apiLesson ? <ApiLessonView key={lesson.id} slug={slug} /> : linuxLesson ? <ShellLessonView key={lesson.id} slug={slug} /> : dsaLesson ? <DsaLessonView key={lesson.id} slug={slug} /> : <LessonPlayer key={lesson.id} subject={subjectId} slug={slug} />}
      </main>
    </div>
  );
}

/** One of the three DSA pages that sit beside the lessons: Which pattern?, the Tintelix 50 and the pattern cheatsheet. */
function DsaGuidePage({ slug }: { slug: (typeof DSA_PAGES)[number]["slug"] }) {
  const page = DSA_PAGES.find((p) => p.slug === slug)!;
  const subject = getSubject("dsa")!;
  return (
    <div className="lesson-page dsa-page dsa-guide">
      <LessonList subject="dsa" title={subject.title} lessons={lessonSummaries("dsa")} current="" />
      <main className="lesson-content">
        <header className="lesson-head">
          <nav className="crumb" aria-label="Breadcrumb">
            <Link href="/dsa">{subject.title}</Link>
            <Icon name="arrowRight" />
            <span>Guides</span>
          </nav>
          <div className="title-row">
            <h1>{page.title}</h1>
          </div>
          <p className="promise">{page.blurb}</p>
        </header>
        {slug === "which-pattern" ? <WhichPattern /> : slug === "tintelix-50" ? <FiftyTable /> : <PatternsSheet />}
      </main>
    </div>
  );
}
