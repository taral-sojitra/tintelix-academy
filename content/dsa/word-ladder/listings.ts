/** Lesson 24's listings, with site markers (LLD §12). A ladder changes one letter at a time, and every word after the first must be in the list. */
const tsApart = `  const oneApart = (a: string, b: string) => a.length === b.length && [...a].filter((c, i) => c !== b[i]).length === 1;`;
const pyApart = `    def one_apart(a, b):
        return len(a) == len(b) and sum(x != y for x, y in zip(a, b)) == 1`;

export const listings = {
  every: {
    ts: `export function ladderLength(begin: string, end: string, words: string[]): number { // @start
${tsApart}
  let best = 0;
  const path = [begin];
  const walk = (w: string) => {
    if (w === end) { // @ladder
      if (!best || path.length < best) best = path.length;
      return;
    }
    for (const next of words) {
      if (!path.includes(next) && oneApart(w, next)) {
        path.push(next); // @try
        walk(next);
        path.pop();
      }
    }
  };
  walk(begin);
  return best; // @done
}`,
    py: `def ladder_length(begin, end, words):  # @start
${pyApart}
    best = 0
    path = [begin]

    def walk(w):
        nonlocal best
        if w == end:  # @ladder
            if not best or len(path) < best:
                best = len(path)
            return
        for nxt in words:
            if nxt not in path and one_apart(w, nxt):
                path.append(nxt)  # @try
                walk(nxt)
                path.pop()

    walk(begin)
    return best  # @done`,
  },
  "no-seen": {
    ts: `export function ladderLength(begin: string, end: string, words: string[]): number { // @start
${tsApart}
  const queue: [string, number][] = [[begin, 1]];
  while (queue.length) {
    const [w, n] = queue.shift()!; // @pop
    if (w === end) return n; // @found
    for (const next of words) {
      if (oneApart(w, next)) queue.push([next, n + 1]); // @push
    }
  }
  return 0; // @none
}`,
    py: `def ladder_length(begin, end, words):  # @start
    from collections import deque
${pyApart}
    queue = deque([(begin, 1)])
    while queue:
        w, n = queue.popleft()  # @pop
        if w == end:
            return n  # @found
        for nxt in words:
            if one_apart(w, nxt):
                queue.append((nxt, n + 1))  # @push
    return 0  # @none`,
  },
  seen: {
    ts: `export function ladderLength(begin: string, end: string, words: string[]): number { // @start
${tsApart}
  const queue: [string, number][] = [[begin, 1]];
  const seen = new Set([begin]);
  while (queue.length) {
    const [w, n] = queue.shift()!; // @pop
    if (w === end) return n; // @found
    for (const next of words) {
      if (!seen.has(next) && oneApart(w, next)) { // @changed
        seen.add(next);
        queue.push([next, n + 1]); // @push
      }
    }
  }
  return 0; // @none
}`,
    py: `def ladder_length(begin, end, words):  # @start
    from collections import deque
${pyApart}
    queue = deque([(begin, 1)])
    seen = {begin}
    while queue:
        w, n = queue.popleft()  # @pop
        if w == end:
            return n  # @found
        for nxt in words:
            if nxt not in seen and one_apart(w, nxt):  # @changed
                seen.add(nxt)
                queue.append((nxt, n + 1))  # @push
    return 0  # @none`,
  },
};
