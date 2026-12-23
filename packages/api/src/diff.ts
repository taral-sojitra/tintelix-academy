/** One line of a body diff: "-" should come back, "+" came back instead, " " is the same in both (or "…" for lines left out). */
export interface DiffLine {
  op: " " | "-" | "+";
  text: string;
}

const CONTEXT = 2;
const MAX_LINES = 40;
const GAP: DiffLine = { op: " ", text: "…" };

const parse = (s: string): { ok: true; value: unknown } | { ok: false } => {
  try {
    return { ok: true, value: JSON.parse(s) };
  } catch {
    return { ok: false };
  }
};

/** Equal as JSON values: object keys in any order. */
export function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === (b as unknown[]).length && a.every((x, i) => sameJson(x, (b as unknown[])[i]));
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && sameJson((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** Two bodies are the same reply: equal JSON values, or the same text when either isn't JSON. */
export function sameBody(a: string, b: string): boolean {
  const pa = parse(a);
  const pb = parse(b);
  return pa.ok && pb.ok ? sameJson(pa.value, pb.value) : a === b;
}

/** `got` with its object keys put in `want`'s order where both have them, so a diff shows real differences only. */
function align(got: unknown, want: unknown): unknown {
  if (Array.isArray(got)) return got.map((x, i) => align(x, Array.isArray(want) ? want[i] : undefined));
  if (typeof got !== "object" || got === null) return got;
  const g = got as Record<string, unknown>;
  const w = typeof want === "object" && want !== null && !Array.isArray(want) ? (want as Record<string, unknown>) : {};
  const keys = [...Object.keys(w).filter((k) => Object.hasOwn(g, k)), ...Object.keys(g).filter((k) => !Object.hasOwn(w, k))];
  return Object.fromEntries(keys.map((k) => [k, align(g[k], w[k])]));
}

function lineDiff(a: string[], b: string[]): DiffLine[] {
  const n = a.length;
  const m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) {
      out.push({ op: " ", text: a[i]! });
      i++;
      j++;
    } else if (j >= m || (i < n && dp[i + 1]![j]! >= dp[i]![j + 1]!)) out.push({ op: "-", text: a[i++]! });
    else out.push({ op: "+", text: b[j++]! });
  }
  return out;
}

/**
 * How `got` differs from `want`, line by line: JSON pretty-printed with two spaces (keys lined up), other text as it
 * is. Only changed lines and two lines around them, gaps shown as "…", at most 40 lines. Equal bodies give no lines.
 */
export function bodyDiff(want: string, got: string): DiffLine[] {
  if (sameBody(want, got)) return [];
  const pw = parse(want);
  const pg = parse(got);
  const a = pw.ok ? JSON.stringify(pw.value, null, 2) : want;
  const b = pg.ok ? JSON.stringify(pw.ok ? align(pg.value, pw.value) : pg.value, null, 2) : got;
  const ops = lineDiff(a.split("\n"), b.split("\n"));
  const near = new Array<boolean>(ops.length).fill(false);
  ops.forEach((o, k) => {
    if (o.op === " ") return;
    for (let d = Math.max(0, k - CONTEXT); d <= Math.min(ops.length - 1, k + CONTEXT); d++) near[d] = true;
  });
  const out: DiffLine[] = [];
  let gap = false;
  ops.forEach((o, k) => {
    if (!near[k]) {
      gap = true;
      return;
    }
    if (gap) out.push(GAP);
    gap = false;
    out.push(o);
  });
  if (gap) out.push(GAP);
  return out.length > MAX_LINES ? [...out.slice(0, MAX_LINES), GAP] : out;
}
