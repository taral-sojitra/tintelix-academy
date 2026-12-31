import type { SearchDoc } from "@tintelix/content/search";

/** Searches shown while the box is empty; choosing one fills the box. */
export const EXAMPLES = ["p99", "LEFT JOIN", "Kafka", "binary search", "chmod"];

/** Short forms learners type, and the words they stand for. Each short form also matches itself. */
const SHORT: Record<string, string[]> = {
  k8s: ["kubernetes"],
  lb: ["load", "balanc"],
  db: ["database"],
  dns: ["domain", "name"],
  jwt: ["json", "web", "token"],
  api: ["application", "programming", "interface"],
  sql: ["structured", "query", "language"],
  dp: ["dynamic", "programming"],
};

/** How much a word found in each field counts: names first, cheatsheet lines last. */
const WEIGHT = { name: 10, subtitle: 8, summary: 4, extra: 4, where: 4, heading: 3, line: 2 } as const;
type FieldKind = keyof typeof WEIGHT;

interface Word {
  w: string;
  start: number;
  end: number;
}
interface Field {
  kind: FieldKind;
  text: string;
  words: Word[];
}
interface PreparedDoc {
  doc: SearchDoc;
  name: string;
  fields: Field[];
}
export interface Prepared {
  docs: PreparedDoc[];
}

export interface Hit {
  doc: SearchDoc;
  /** Where it opens: the page, or a lesson's cheatsheet when only the cheatsheet matched. */
  href: string;
  label: string;
  snippet: { text: string; marks: [number, number][] };
}

const LABEL: Record<SearchDoc["kind"], string> = { lesson: "Lesson", challenge: "Challenge", component: "Component", guide: "Guide", page: "Page", subject: "Subject" };

/** Lower case, with accents taken off ("Résumé" → "resume"). */
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase();

/** The words of a text, folded, with where each sits in the original. A word keeps its accent marks, typed apart or not ("re\u0301sume\u0301"). */
function wordsOf(text: string): Word[] {
  const out: Word[] = [];
  for (const m of text.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu)) out.push({ w: fold(m[0]), start: m.index!, end: m.index! + m[0].length });
  return out;
}

const field = (kind: FieldKind, text: string | undefined): Field[] => (text ? [{ kind, text, words: wordsOf(text) }] : []);

/** Splits every field into words once, so each keystroke only compares. */
export function prepareIndex(docs: SearchDoc[]): Prepared {
  return {
    docs: docs.map((doc) => ({
      doc,
      name: fold(doc.name),
      fields: [
        ...field("name", doc.name),
        ...field("subtitle", doc.subtitle),
        ...field("summary", doc.summary),
        ...field("extra", doc.extra),
        ...field("where", doc.where),
        ...(doc.sheet ?? []).flatMap((s) => [...field("heading", s.heading), ...s.lines.flatMap((l) => field("line", l))]),
      ],
    })),
  };
}

/** Edit distance of at most one (one letter added, dropped or changed). */
function oneOff(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** A query word against a field word: a start of it, or (with typos allowed, five letters or more) one letter off it or its start. */
function wordMatch(q: string, w: string, typos: boolean): "exact" | "start" | null {
  if (w === q) return "exact";
  if (w.startsWith(q)) return "start";
  if (typos && q.length >= 5 && (oneOff(q, w) || oneOff(q, w.slice(0, q.length)) || oneOff(q, w.slice(0, q.length + 1)))) return "start";
  return null;
}

/** A query term: its own word, or the words a short form stands for (all of them). */
type Term = string[][];

function termsOf(query: string): Term[] {
  const seen = new Set<string>();
  const terms: Term[] = [];
  for (const { w } of wordsOf(query.slice(0, 200))) {
    if (seen.has(w)) continue;
    seen.add(w);
    terms.push(SHORT[w] ? [[w], SHORT[w]] : [[w]]);
  }
  return terms;
}

/** How a term matches one field: its score, and the field words it matched. */
function termInField(term: Term, f: Field, typos: boolean): { score: number; words: Word[] } | null {
  let best: { score: number; words: Word[] } | null = null;
  for (const alt of term) {
    const words: Word[] = [];
    let exact = true;
    for (const q of alt) {
      let found: Word | undefined;
      let how: "exact" | "start" | null = null;
      for (const w of f.words) {
        how = wordMatch(q, w.w, typos);
        if (how) {
          found = w;
          break;
        }
      }
      if (!found) {
        words.length = 0;
        break;
      }
      words.push(found);
      if (how !== "exact") exact = false;
    }
    if (!words.length) continue;
    const score = WEIGHT[f.kind] * (exact ? 1.25 : 1);
    if (!best || score > best.score) best = { score, words };
  }
  return best;
}

const SHEET: FieldKind[] = ["heading", "line"];

/** About 120 characters of a long line, around its first mark, with "…" where it was cut. */
function cut(text: string, marks: [number, number][]): { text: string; marks: [number, number][] } {
  if (text.length <= 130 || !marks.length) return { text, marks };
  const first = marks[0]![0];
  let start = Math.max(0, first - 50);
  if (start > 0) start = text.indexOf(" ", start) + 1 || start;
  let end = Math.min(text.length, start + 120);
  if (end < text.length) end = text.lastIndexOf(" ", end) > first ? text.lastIndexOf(" ", end) : end;
  const lead = start > 0 ? "…" : "";
  const tail = end < text.length ? "…" : "";
  const shift = lead.length - start;
  return { text: `${lead}${text.slice(start, end).trim()}${tail}`, marks: marks.filter(([a, b]) => a >= start && b <= end).map(([a, b]) => [a + shift, b + shift]) };
}

function run(index: Prepared, terms: Term[], typos: boolean, folded: string): (Hit & { score: number })[] {
  const hits: (Hit & { score: number })[] = [];
  for (const p of index.docs) {
    let score = 0;
    let onlySheet = true;
    const perField = new Map<Field, Word[]>();
    let all = true;
    for (const term of terms) {
      let best: { score: number; field: Field } | null = null;
      for (const f of p.fields) {
        const m = termInField(term, f, typos);
        if (!m) continue;
        perField.set(f, [...(perField.get(f) ?? []), ...m.words]);
        if (!best || m.score > best.score) best = { score: m.score, field: f };
      }
      if (!best) {
        all = false;
        break;
      }
      score += best.score;
      if (!SHEET.includes(best.field.kind)) onlySheet = false;
    }
    if (!all) continue;
    // A name that is exactly what was typed comes first ("SQL" finds the subject before "SQL injection").
    if (p.name === folded) score += 5;
    const toSheet = onlySheet && !!p.doc.sheetHref;
    // The snippet: the cheatsheet line with the most matches when it opens the cheatsheet; else the summary, or the extra when only it matched.
    const pick = (kinds: FieldKind[]) =>
      [...perField.entries()].filter(([f]) => kinds.includes(f.kind)).sort((a, b) => new Set(b[1].map((w) => w.w)).size - new Set(a[1].map((w) => w.w)).size)[0];
    const shown = toSheet ? pick(["line", "heading"]) : (pick(["summary"]) ?? pick(["extra"]));
    const text = shown ? shown[0].text : p.doc.summary;
    const words = shown ? shown[1] : (perField.get(p.fields.find((f) => f.kind === "summary")!) ?? []);
    const marks = [...new Map(words.map((w) => [w.start, [w.start, w.end] as [number, number]])).values()].sort((a, b) => a[0] - b[0]);
    // A summary is shown whole; only a cheatsheet line or an extra is cut around its first match.
    const whole = !shown || shown[0].kind === "summary";
    hits.push({ doc: p.doc, href: toSheet ? p.doc.sheetHref! : p.doc.href, label: toSheet ? "Cheatsheet" : LABEL[p.doc.kind], snippet: whole ? { text, marks } : cut(text, marks), score });
  }
  return hits;
}

/** The best matches for a query: every word must start a word in the result; with no match at all, one typo is allowed. */
export function search(index: Prepared, query: string, limit = 20): Hit[] {
  const terms = termsOf(query);
  if (!terms.length) return [];
  const folded = fold(query.trim());
  let hits = run(index, terms, false, folded);
  if (!hits.length) hits = run(index, terms, true, folded);
  const order = (h: Hit) => (h.doc.kind === "lesson" ? 0 : 1);
  return hits
    .sort((a, b) => b.score - a.score || order(a) - order(b) || a.doc.name.length - b.doc.name.length)
    .slice(0, limit)
    .map(({ score: _, ...h }) => h);
}
