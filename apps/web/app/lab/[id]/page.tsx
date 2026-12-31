import type { Metadata } from "next";
import { NOT_FOUND, pageMeta } from "../../site";
import { notFound } from "next/navigation";
import { getLesson } from "@tintelix/content";
import { getLabChallenge, labChallenges } from "@tintelix/content/lab";
import { ChallengeView } from "../../../ui/lab/ChallengeView";
import "../../../ui/lab/lab.css";

export const dynamicParams = false;

export function generateStaticParams() {
  return labChallenges.map((c) => ({ id: c.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const c = getLabChallenge((await params).id);
  return c ? pageMeta({ title: c.title, description: c.oneLine, path: `/lab/${c.id}`, ownCard: true }) : NOT_FOUND;
}

/** One Design Lab challenge. The lessons it uses are looked up here, so the page's own code stays small. */
export default async function ChallengePage({ params }: { params: Promise<{ id: string }> }) {
  const challenge = getLabChallenge((await params).id);
  if (!challenge) notFound();
  const lessons = challenge.lessons.flatMap((l) => {
    const lesson = getLesson(l.subject, l.slug);
    return lesson ? [{ href: `/${lesson.home}/${lesson.slug}`, title: lesson.topic }] : [];
  });
  return <ChallengeView challenge={challenge} lessons={lessons} />;
}
