import type { Tracer } from "@tintelix/dsa";

type In = { words: string[]; prefix: string };
const ROOT = "^";
const idOf = (path: string) => (path ? path : ROOT);

/** Autocomplete that counts a word only where its branch ends: a word that is also the start of a longer one is lost. */
export function leavesOnly(t: Tracer, { words, prefix }: In) {
  const tree = t.tree("trie", { compact: true });
  tree.node(ROOT, "·");
  const have = new Set<string>();
  for (const w of words) {
    let path = "";
    for (const ch of w) {
      const next = path + ch;
      if (!have.has(next)) {
        have.add(next);
        tree.node(next, ch, idOf(path));
      }
      path = next;
    }
  }
  const ends = new Set(words);
  const matches = t.map("matches");
  t.set("prefix", prefix || "(empty)");
  tree.mark(ROOT, "active");
  t.at("start", `Walk down "${prefix}" from the root`);
  let path = "";
  for (const ch of prefix) {
    t.count();
    const next = path + ch;
    if (!have.has(next)) {
      tree.mark(idOf(path), "bad");
      t.at("missing", `No "${ch}" after "${path || "the root"}": nothing starts with "${prefix}"`);
      return t.result([]);
    }
    tree.mark(idOf(path), "done");
    tree.mark(next, "active");
    path = next;
    t.at("walk", `Step down to "${path}"`);
  }
  const out: string[] = [];
  const kids = (p: string) => [...have].filter((x) => x.length === p.length + 1 && x.startsWith(p)).sort();
  const collect = (p: string) => {
    t.count();
    const below = kids(p);
    if (!below.length) {
      tree.mark(idOf(p), "found");
      out.push(p);
      matches.put(String(out.length), p);
      t.at("collect", `"${p}" has no letters below it: it counts as a word`);
    } else if (ends.has(p)) {
      tree.mark(idOf(p), "bad");
      t.at("bad", `"${p}" ends a word, but letters hang below it, so it isn't counted`);
    } else {
      tree.mark(idOf(p), "found");
      t.at("collect", `"${p || "the root"}" has letters below it: keep going`);
    }
    for (const k of below) collect(k);
  };
  collect(path);
  t.at("done", `It finds ${out.length} word${out.length === 1 ? "" : "s"} below "${prefix}"`);
  t.result(out);
}
