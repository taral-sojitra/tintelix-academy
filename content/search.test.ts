import { describe, expect, it } from "vitest";
import { cheatsheetCounts } from "@tintelix/dsa";
import { fillOutputs } from "@tintelix/schema/format";
import { apiLessons, components, DSA_PAGES, dsaCode, dsaLessons, lessons, lessonSummaries, linuxLessons, sqlLessons, subjects } from "./index";
import { searchDocs } from "./search";
import { labChallenges } from "./lab";

const docs = searchDocs();
/** As the index writes a line: no ** or backticks, spaces collapsed. */
const plainText = (t: string) => t.replace(/\*\*/g, "").replace(/`/g, "").replace(/\s+/g, " ").trim();
const byKind = (k: string) => docs.filter((d) => d.kind === k);

describe("the search index", () => {
  it("lists every available lesson once, under its home subject, with its cheatsheet", () => {
    const available = subjects.flatMap((s) => lessonSummaries(s.id).filter((l) => l.available && l.home === s.id).map((l) => ({ ...l, subject: s })));
    const lessonDocs = byKind("lesson");
    expect(lessonDocs.length).toBe(available.length);
    expect(available.length).toBeGreaterThan(200);
    for (const l of available) {
      const d = lessonDocs.find((x) => x.href === l.href)!;
      expect(d, l.href).toBeTruthy();
      expect(d.name).toBe(l.topic);
      expect(d.where).toBe(`${l.subject.title} › ${l.module}`);
      expect(d.sheetHref).toBe(`${l.href}/cheatsheet`);
      expect(d.sheet!.length, l.href).toBeGreaterThan(0);
    }
    const latency = lessonDocs.find((d) => d.href === "/system-design/latency-percentiles")!;
    expect(latency.subtitle).toBe("The average is lying");
  });

  it("fills cheatsheet numbers and leaves no ** or backtick", () => {
    for (const d of byKind("lesson"))
      for (const s of d.sheet!)
        for (const line of [s.heading, ...s.lines]) {
          expect(line, d.href).not.toContain("**");
          expect(line, d.href).not.toContain("`");
        }
    // A stage lesson's numbers come from its model, as on its cheatsheet page: none of its outputs is left unfilled.
    for (const l of lessons) {
      const d = byKind("lesson").find((x) => x.href === `/${l.home}/${l.slug}`);
      if (!d) continue;
      const outputs = l.model.run({ ...l.model.defaults, ...l.cheatsheetInputs });
      for (const line of d.sheet!.flatMap((s) => [s.heading, ...s.lines])) for (const m of line.matchAll(/\{([A-Za-z][A-Za-z0-9]*)/g)) expect(m[1]! in outputs, `${d.href}: ${line}`).toBe(false);
    }
    const withNumbers = byKind("lesson").filter((d) => lessons.some((l) => `/${l.home}/${l.slug}` === d.href && l.cheatsheet.some((c) => c.text.some((t) => /\{[A-Za-z]/.test(t)))));
    expect(withNumbers.length).toBeGreaterThan(0);
    for (const d of withNumbers) expect(d.sheet!.flatMap((s) => s.lines).join(" "), d.href).toMatch(/\d/);
  });

  it("keeps the literal braces a cheatsheet page shows, rather than turning them into …", () => {
    const keys = byKind("lesson").find((d) => d.href === "/apis/api-keys")!;
    expect(keys.sheet!.flatMap((s) => s.lines).join(" ")).toContain("DELETE /v1/keys/{id}");
    const ladder = byKind("lesson").find((d) => d.href === "/dsa/word-ladder")!;
    expect(ladder.sheet!.flatMap((s) => s.lines).join(" ")).toContain("seen = {begin}");
  });

  it("fills DSA cheatsheet numbers as the cheatsheet page does", () => {
    for (const l of dsaLessons) {
      const d = byKind("lesson").find((x) => x.href === `/${l.home}/${l.slug}`)!;
      const counts = cheatsheetCounts(l, dsaCode[l.slug]!.algos);
      const lines = d.sheet!.flatMap((s) => s.lines);
      for (const c of l.cheatsheet) for (const t of c.text) expect(lines, d.href).toContain(plainText(fillOutputs(t, counts)));
      for (const line of lines) for (const m of line.matchAll(/\{([A-Za-z][A-Za-z0-9]*)/g)) expect(m[1]! in counts, `${d.href}: ${line}`).toBe(false);
    }
  });

  it("indexes a DSA lesson's pattern card, time and space, and questions to ask, as its cheatsheet page shows them", () => {
    const l = dsaLessons.find((x) => x.slug === "two-pointers")!;
    const d = byKind("lesson").find((x) => x.href === "/dsa/two-pointers")!;
    const headings = d.sheet!.map((s) => s.heading);
    expect(headings.slice(0, 3)).toEqual(["When to reach for it", "Time and space", "Questions to ask"]);
    const card = d.sheet![0]!.lines;
    expect(card[0]).toBe(`Signal: ${l.card!.signal}`);
    expect(card.map((x) => x.split(":")[0])).toEqual(["Signal", "Reach for", "Ask yourself", "Why it works", "Trap"]);
    expect(d.sheet![1]!.lines).toContain("Two pointers: O(n) time, O(1) extra space");
    expect(d.sheet![2]!.lines).toEqual(l.ask);
  });

  it("indexes a task lesson's syntax card and Watch out, as its cheatsheet page shows them", () => {
    for (const l of [...sqlLessons, ...apiLessons, ...linuxLessons]) {
      const d = byKind("lesson").find((x) => x.href === `/${l.home}/${l.slug}`)!;
      expect(d.sheet![0], d.href).toEqual({ heading: "Syntax", lines: [plainText(l.syntax.code)] });
      expect(d.sheet!.at(-1), d.href).toEqual({ heading: "Watch out", lines: [plainText(l.mistake)] });
    }
  });

  it("lists the eight challenges and free build, every component card, the DSA guides, the subjects and the main pages", () => {
    expect(byKind("challenge").map((d) => d.href).sort()).toEqual([...labChallenges.map((c) => `/lab/${c.id}`), "/lab/build"].sort());
    expect(byKind("component").map((d) => d.name)).toEqual(components.map((c) => c.name));
    expect(byKind("guide").map((d) => d.href)).toEqual(DSA_PAGES.map((p) => `/dsa/${p.slug}`));
    expect(byKind("subject").map((d) => d.href)).toEqual(subjects.map((s) => `/${s.id}`));
    expect(byKind("page").map((d) => d.href)).toEqual(["/practice", "/cheatsheets", "/lab", "/components"]);
  });

  it("gives every result an href that leads somewhere", () => {
    const lessonHrefs = new Set([...lessons, ...sqlLessons, ...apiLessons, ...linuxLessons, ...dsaLessons].map((l) => `/${l.home}/${l.slug}`));
    const cards = new Set(components.map((c) => c.id));
    for (const d of docs) {
      const href = d.href;
      if (d.kind === "lesson") {
        expect(lessonHrefs.has(href), href).toBe(true);
        expect(d.sheetHref).toBe(`${href}/cheatsheet`);
      } else if (d.kind === "component") expect(cards.has(href.replace("/components#", "")), href).toBe(true);
      else expect(href, href).toMatch(/^\/(practice|cheatsheets|lab|components|lab\/[a-z-]+|dsa\/[a-z0-9-]+|[a-z-]+)$/);
    }
  });

  it("keeps ids unique", () => {
    expect(new Set(docs.map((d) => d.id)).size).toBe(docs.length);
  });
});

describe("component entries", () => {
  it("reads a component's tools as a list", () => {
    const broker = searchDocs().find((d) => d.id === "component:broker" || d.name === "Message broker")!;
    expect(broker.extra).toMatch(/Tools: Apache Kafka, RabbitMQ, /);
    expect(broker.extra).toMatch(/\.$/);
  });
});
