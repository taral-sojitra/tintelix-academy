const tsNode = `class TrieNode {
  children = new Map<string, TrieNode>();
  end = false;
}
`;
const pyNode = `class TrieNode:
    def __init__(self):
        self.children = {}
        self.end = False
`;

/** Lesson 15's listings, with site markers (LLD §12). */
export const listings = {
  scan: {
    ts: `export function autocomplete(words: string[], prefix: string): string[] { // @start
  const out: string[] = [];
  for (const w of words) {
    let i = 0;
    while (i < prefix.length && w[i] === prefix[i]) i++; // @compare
    if (i === prefix.length) out.push(w); // @match
  }
  return out.sort(); // @done
}`,
    py: `def autocomplete(words, prefix):  # @start
    out = []
    for w in words:
        i = 0
        while i < len(prefix) and i < len(w) and w[i] == prefix[i]:  # @compare
            i += 1
        if i == len(prefix):
            out.append(w)  # @match
    return sorted(out)  # @done`,
  },
  build: {
    ts: `${tsNode}
export function countNodes(words: string[]): number { // @start
  const root = new TrieNode();
  let nodes = 0;
  for (const w of words) {
    let node = root;
    for (const ch of w) {
      let next = node.children.get(ch); // @follow
      if (!next) {
        next = new TrieNode();
        node.children.set(ch, next); // @add @changed
        nodes++;
      }
      node = next;
    }
    node.end = true; // @end
  }
  return nodes; // @done
}`,
    py: `${pyNode}
def count_nodes(words):  # @start
    root = TrieNode()
    nodes = 0
    for w in words:
        node = root
        for ch in w:
            nxt = node.children.get(ch)  # @follow
            if not nxt:
                nxt = TrieNode()
                node.children[ch] = nxt  # @add @changed
                nodes += 1
            node = nxt
        node.end = True  # @end
    return nodes  # @done`,
  },
  trie: {
    ts: `${tsNode}
export function autocomplete(words: string[], prefix: string): string[] {
  // Build the trie first (the build step shows how).
  const root = new TrieNode();
  for (const w of words) {
    let node = root;
    for (const ch of w) {
      if (!node.children.has(ch)) node.children.set(ch, new TrieNode());
      node = node.children.get(ch)!;
    }
    node.end = true;
  }

  let node = root; // @start
  for (const ch of prefix) {
    const next = node.children.get(ch);
    if (!next) return []; // @missing
    node = next; // @walk @changed
  }
  const out: string[] = [];
  function collect(n: TrieNode, word: string): void {
    if (n.end) out.push(word); // @collect
    for (const ch of [...n.children.keys()].sort()) collect(n.children.get(ch)!, word + ch);
  }
  collect(node, prefix);
  return out; // @done
}`,
    py: `${pyNode}
def autocomplete(words, prefix):
    # Build the trie first (the build step shows how).
    root = TrieNode()
    for w in words:
        node = root
        for ch in w:
            node = node.children.setdefault(ch, TrieNode())
        node.end = True

    node = root  # @start
    for ch in prefix:
        if ch not in node.children:
            return []  # @missing
        node = node.children[ch]  # @walk @changed
    out = []
    def collect(n, word):
        if n.end:
            out.append(word)  # @collect
        for ch in sorted(n.children):
            collect(n.children[ch], word + ch)
    collect(node, prefix)
    return out  # @done`,
  },
};
