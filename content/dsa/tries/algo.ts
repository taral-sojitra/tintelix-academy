import type { Tracer, TTree } from "@tintelix/dsa";

type In = { words: string[]; prefix: string };
const ROOT = "^";
const idOf = (path: string) => (path ? path : ROOT);

/** Autocomplete the slow way: compare the prefix with the start of every word. */
export function scanWords(t: Tracer, { words, prefix }: In) {
  const list = t.map("words");
  const matches = t.map("matches");
  words.forEach((w, i) => list.put(String(i + 1), w));
  t.set("prefix", prefix || "(empty)");
  t.at("start", words.length ? `Compare "${prefix}" with the start of every word` : "No words to search");
  const out: string[] = [];
  words.forEach((w, i) => {
    let k = 0;
    while (k < prefix.length) {
      t.count();
      if (w[k] !== prefix[k]) break;
      k++;
    }
    const key = String(i + 1);
    list.clearMarks();
    if (k === prefix.length) {
      out.push(w);
      list.mark(key, "found");
      matches.put(String(out.length), w);
      t.at("match", `${w} starts with "${prefix}"`);
    } else {
      list.mark(key, "dim");
      t.at("compare", `${w} differs at letter ${k + 1}`);
    }
  });
  list.clearMarks();
  t.at("done", `${out.length} word${out.length === 1 ? "" : "s"} start${out.length === 1 ? "s" : ""} with "${prefix}"`);
  t.result([...out].sort());
}

/** Inserts one word, adding a node for each letter that isn't on the path yet. */
function insert(t: Tracer | null, tree: TTree, have: Set<string>, w: string) {
  let path = "";
  for (const ch of w) {
    const next = path + ch;
    if (!have.has(next)) {
      have.add(next);
      tree.node(next, ch, idOf(path));
      if (t) {
        t.count();
        tree.clearMarks();
        tree.mark(next, "active");
        t.at("add", `No "${ch}" after "${path || "the root"}": add it`);
      }
    } else if (t) {
      t.count();
      tree.clearMarks();
      tree.mark(next, "active");
      t.at("follow", `"${next}" is already there: follow it`);
    }
    path = next;
  }
  tree.end(idOf(path), true);
  if (t) {
    tree.clearMarks();
    tree.mark(idOf(path), "found");
    t.at("end", `Mark the end of ${w}`);
  }
}

/** Build a trie: each word runs along a path from the root, sharing the nodes of its common beginning. */
export function buildTrie(t: Tracer, { words }: In) {
  const tree = t.tree("trie", { compact: true });
  tree.node(ROOT, "·");
  const have = new Set<string>();
  t.at("start", words.length ? "Insert the words one at a time, letter by letter" : "No words: just the root");
  for (const w of words) insert(t, tree, have, w);
  tree.clearMarks();
  t.at("done", `${have.size} node${have.size === 1 ? "" : "s"} for ${words.reduce((s, w) => s + w.length, 0)} letters`);
  t.result(have.size);
}

/** Autocomplete with a trie: walk down the prefix, then collect every word below it. */
export function autocomplete(t: Tracer, { words, prefix }: In) {
  const tree = t.tree("trie", { compact: true });
  tree.node(ROOT, "·");
  const have = new Set<string>();
  for (const w of words) insert(null, tree, have, w);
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
    tree.mark(idOf(p), "found");
    if (ends.has(p)) {
      out.push(p);
      matches.put(String(out.length), p);
      t.at("collect", `"${p}" ends a word: it's a match`);
    } else t.at("collect", `"${p || "the root"}" isn't a word end: keep going`);
    for (const k of kids(p)) collect(k);
  };
  collect(path);
  t.at("done", `${out.length} word${out.length === 1 ? "" : "s"} below "${prefix}"`);
  t.result(out);
}
