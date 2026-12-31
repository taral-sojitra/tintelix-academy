import { describe, expect, it } from "vitest";
import type { SearchDoc } from "@tintelix/content/search";
import { searchDocs } from "@tintelix/content/search";
import { EXAMPLES, prepareIndex, search } from "./match";

const doc = (d: Partial<SearchDoc> & { id: string; name: string }): SearchDoc => ({ kind: "lesson", where: "System Design › Speed", href: `/system-design/${d.id}`, summary: "", ...d });
const small = prepareIndex([
  doc({ id: "caching", name: "Caching", subtitle: "Survive the flash sale", summary: "Keep hot data close so the database rests.", sheetHref: "/system-design/caching/cheatsheet", sheet: [{ heading: "Hit rate", lines: ["A 90% hit rate sends one read in ten to the database."] }] }),
  doc({ id: "cdn", name: "CDN", summary: "Serve files from near the user; caching at the edge.", sheetHref: "/system-design/cdn/cheatsheet", sheet: [{ heading: "Edges", lines: ["Cache-Control max-age sets how long an edge keeps a file."] }] }),
  doc({ id: "idempotency", name: "Idempotency", summary: "Retry safely with an idempotency key.", sheetHref: "/apis/idempotency/cheatsheet", sheet: [{ heading: "Keys", lines: ["Send the same key twice and the server does the work once."] }] }),
  doc({ id: "kubernetes", name: "Kubernetes", summary: "Keep three running, whatever happens.", sheetHref: "/microservices/kubernetes/cheatsheet", sheet: [{ heading: "Pods", lines: ["A crashed pod is replaced."] }] }),
  doc({ id: "lb", name: "Load balancing", summary: "Spread requests across machines.", sheetHref: "/system-design/lb/cheatsheet", sheet: [{ heading: "Health", lines: ["Health checks take a dead machine out."] }] }),
  doc({ id: "cafe", name: "Café queues", summary: "Résumé of waiting in line.", sheetHref: "/x/cafe/cheatsheet", sheet: [{ heading: "Long", lines: [`${"A very long line about nothing much at all, ".repeat(4)}and then the word needle appears here, ${"followed by a great deal more filler text that goes on. ".repeat(3)}`] }] }),
  { id: "challenge:free-build", kind: "challenge", name: "Free build", where: "Design Lab", href: "/lab/build", summary: "Every part, your own traffic." },
]);
const hrefs = (q: string) => search(small, q).map((h) => h.href);

describe("site search matching", () => {
  it("needs every word to start a word in the result", () => {
    expect(hrefs("cach")).toEqual(expect.arrayContaining(["/system-design/caching", "/system-design/cdn"]));
    expect(hrefs("idem key")).toEqual(["/system-design/idempotency"]);
    expect(hrefs("idem banana")).toEqual([]);
    // The middle of a word isn't its start (two letters off is beyond the typo allowance too).
    expect(hrefs("mpotency")).toEqual([]);
  });

  it("ranks a name match above a summary match above a cheatsheet match", () => {
    expect(hrefs("caching")).toEqual(["/system-design/caching", "/system-design/cdn"]);
    const db = search(small, "database");
    expect(db[0]!.href).toBe("/system-design/caching");
    expect(db[0]!.label).toBe("Lesson");
  });

  it("opens the cheatsheet when only the cheatsheet matches, labelled Cheatsheet", () => {
    const [hit] = search(small, "max-age");
    expect(hit!.href).toBe("/system-design/cdn/cheatsheet");
    expect(hit!.label).toBe("Cheatsheet");
    expect(hit!.snippet.text).toBe("Cache-Control max-age sets how long an edge keeps a file.");
  });

  it("expands short forms", () => {
    expect(hrefs("k8s")[0]).toBe("/system-design/kubernetes");
    expect(hrefs("lb")[0]).toBe("/system-design/lb");
    expect(hrefs("db")[0]).toBe("/system-design/caching");
  });

  it("allows one typo when nothing matches exactly, in words of five letters or more", () => {
    expect(hrefs("kubernets")).toEqual(["/system-design/kubernetes"]);
    expect(hrefs("idempotancy")).toEqual(["/system-design/idempotency"]);
    // Short words get no typo allowance, and an exact match means no fallback.
    expect(hrefs("cdm")).toEqual([]);
    expect(hrefs("cdn")[0]).toBe("/system-design/cdn");
  });

  it("ignores case and diacritics", () => {
    expect(hrefs("CAFE")).toEqual(["/system-design/cafe"]);
    expect(hrefs("resume")).toEqual(["/system-design/cafe"]);
    expect(hrefs("Résumé")).toEqual(["/system-design/cafe"]);
  });

  it("marks the matched words in the snippet and cuts long lines around the first match", () => {
    const [idem] = search(small, "idem key");
    const marked = idem!.snippet.marks.map(([a, b]) => idem!.snippet.text.slice(a, b));
    expect(marked).toEqual(["idempotency", "key"]);
    const [long] = search(small, "needle");
    expect(long!.snippet.text.length).toBeLessThanOrEqual(130);
    expect(long!.snippet.text.startsWith("…")).toBe(true);
    expect(long!.snippet.text.endsWith("…")).toBe(true);
    expect(long!.snippet.marks.map(([a, b]) => long!.snippet.text.slice(a, b))).toEqual(["needle"]);
    // A match on the name alone shows the summary.
    expect(search(small, "free")[0]!.snippet.text).toBe("Every part, your own traffic.");
  });

  it("shows a long summary whole, with its matches marked", () => {
    const summary = `Pick a shard key that spreads writes evenly. ${"Hot keys pile onto one machine while the rest sit idle, so the busiest shard sets the pace. ".repeat(2)}`.trim();
    const index = prepareIndex([doc({ id: "sharding", name: "Sharding", summary })]);
    const [hit] = search(index, "idle");
    expect(summary.length).toBeGreaterThan(130);
    expect(hit!.snippet.text).toBe(summary);
    expect(hit!.snippet.marks.map(([a, b]) => hit!.snippet.text.slice(a, b))).toEqual(["idle"]);
  });

  it("reads a word typed or pasted with decomposed accents as one word", () => {
    expect(hrefs("Re\u0301sume\u0301")).toEqual(["/system-design/cafe"]);
    expect(hrefs("cafe\u0301")).toEqual(["/system-design/cafe"]);
  });

  it("never chokes on empty, punctuation-only, regex-like, very long or non-ASCII queries", () => {
    for (const q of ["", "   ", "...", "(*)", "\\", "[a-", ".*", "?".repeat(5), "x".repeat(5000), "नमस्ते", "🙂"]) expect(() => search(small, q), q).not.toThrow();
    expect(search(small, "")).toEqual([]);
    expect(search(small, "  ,.; ")).toEqual([]);
    expect(search(small, "(cach*")[0]!.href).toBe("/system-design/caching");
  });

  it("finds the right lesson first on the real index", () => {
    const real = prepareIndex(searchDocs());
    const first = (q: string) => search(real, q)[0]!.href;
    expect(first("p99")).toBe("/system-design/latency-percentiles");
    expect(first("LEFT JOIN")).toBe("/sql/left-join");
    expect(first("Kafka")).toBe("/microservices/kafka-rabbitmq");
    expect(first("binary search")).toBe("/dsa/binary-search");
    expect(first("chmod")).toBe("/linux/chmod");
    expect(first("SQL")).toBe("/sql");
    expect(EXAMPLES).toEqual(["p99", "LEFT JOIN", "Kafka", "binary search", "chmod"]);
    expect(search(real, "a").length).toBeLessThanOrEqual(20);
  });
});
