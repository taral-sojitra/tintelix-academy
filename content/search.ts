import { fillOutputs, PLACEHOLDER } from "@tintelix/schema/format";
import { components } from "./components";
import { DSA_PAGES } from "./dsa/pages";
import { labChallenges } from "./lab";
import { apiLessons, dsaLessons, lessons, lessonSummaries, linuxLessons, sqlLessons } from "./index";
import { subjects } from "./subjects";

/** One thing search can find: a lesson (with its cheatsheet), a Lab challenge, a component card, a DSA guide, a subject or a main page. */
export interface SearchDoc {
  id: string;
  kind: "lesson" | "challenge" | "component" | "guide" | "page" | "subject";
  /** What it's called: a lesson's topic, a challenge's title. */
  name: string;
  /** A lesson's own title ("The average is lying"). */
  subtitle?: string;
  /** Where it lives: "System Design › Measuring systems", "Design Lab". */
  where: string;
  href: string;
  /** The line shown under it when nothing more specific matched. */
  summary: string;
  /** Searched like the summary, shown only when it's where the words are: a lesson's promise, a challenge's brief. */
  extra?: string;
  sheetHref?: string;
  /** A lesson's cheatsheet, numbers filled in, as plain text. */
  sheet?: { heading: string; lines: string[] }[];
}

/** Cheatsheet text as plain words: numbers filled in where the lesson has a model, anything left as "…", no ** or backticks. */
function plain(text: string, outputs?: Record<string, number>): string {
  const filled = outputs ? fillOutputs(text, outputs) : text;
  return filled
    .replace(PLACEHOLDER, "…")
    .replace(/\*\*/g, "")
    .replace(/`/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

type AnyLesson = { id: string; promise: string; cheatsheet: { heading: string; text: string[] }[] };

/** Everything search can find, built from the content when the site is built. */
export function searchDocs(): SearchDoc[] {
  const docs: SearchDoc[] = [];
  const written = new Map<string, AnyLesson>([...sqlLessons, ...apiLessons, ...linuxLessons, ...dsaLessons].map((l) => [l.id, l as AnyLesson]));
  const stage = new Map(lessons.map((l) => [l.id, l]));
  for (const s of subjects) {
    for (const l of lessonSummaries(s.id)) {
      // A lesson shared between subjects is listed once, under its home.
      if (!l.available || l.home !== s.id) continue;
      const st = stage.get(l.id);
      const outputs = st ? st.model.run({ ...st.model.defaults, ...st.cheatsheetInputs }) : undefined;
      const lesson = (st as AnyLesson | undefined) ?? written.get(l.id);
      docs.push({
        id: `lesson:${l.id}`,
        kind: "lesson",
        name: l.topic,
        ...(l.title ? { subtitle: l.title } : {}),
        where: `${s.title} › ${l.module}`,
        href: l.href,
        summary: l.summary,
        ...(lesson?.promise ? { extra: lesson.promise } : {}),
        sheetHref: `${l.href}/cheatsheet`,
        sheet: (lesson?.cheatsheet ?? []).map((c) => ({ heading: plain(c.heading, outputs), lines: c.text.map((t) => plain(t, outputs)) })),
      });
    }
  }
  for (const c of labChallenges)
    docs.push({ id: `challenge:${c.id}`, kind: "challenge", name: c.title, where: "Design Lab", href: `/lab/${c.id}`, summary: c.oneLine, extra: c.brief.join(" ") });
  docs.push({ id: "challenge:free-build", kind: "challenge", name: "Free build", where: "Design Lab", href: "/lab/build", summary: "Every part, your own traffic, numbers that change as you build." });
  for (const c of components)
    docs.push({ id: `component:${c.id}`, kind: "component", name: c.name, where: "Components", href: `/components#${c.id}`, summary: c.oneLine, extra: [...c.useWhen, c.tools.length ? `Tools: ${c.tools.join(", ")}.` : ""].filter(Boolean).join(" ") });
  for (const p of DSA_PAGES) docs.push({ id: `guide:${p.slug}`, kind: "guide", name: p.title, where: "DSA", href: `/dsa/${p.slug}`, summary: p.blurb });
  for (const s of subjects) docs.push({ id: `subject:${s.id}`, kind: "subject", name: s.title, where: "Learn", href: `/${s.id}`, summary: s.blurb });
  docs.push(
    { id: "page:practice", kind: "page", name: "Practice", where: "Tintelix", href: "/practice", summary: "Questions from your lessons come back just before you'd forget them: wrong ones tomorrow, right ones later." },
    { id: "page:cheatsheets", kind: "page", name: "Cheatsheets", where: "Tintelix", href: "/cheatsheets", summary: "One page per lesson: the idea, the numbers and the trap, to keep and come back to before an interview." },
    { id: "page:lab", kind: "page", name: "Design Lab", where: "Tintelix", href: "/lab", summary: "Design systems that hold up under load. Each challenge gives you traffic and limits." },
    { id: "page:components", kind: "page", name: "Components", where: "Tintelix", href: "/components", summary: "The building blocks lessons use, one card each: what it does, when to reach for it, what bites, and numbers worth remembering." },
  );
  return docs;
}
