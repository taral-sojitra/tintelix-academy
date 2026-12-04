import type { Field, InputSpec } from "@tintelix/schema";

export type Parsed = { ok: true; value: Record<string, unknown> } | { ok: false; errors: Record<string, string> };

/** Minus sign for display, so −99 reads as a negative number and not a dash. */
const num = (n: number) => (n < 0 ? `−${-n}` : String(n));
const WHOLE = /^-?\d+$/;

/** Checks one field's value; returns the plain-words problem, or null. */
function problem(field: Field, value: unknown): string | null {
  if (field.kind === "intervals") {
    if (!Array.isArray(value)) return "Give some intervals.";
    const iv = value as number[][];
    const name = (p: number[]) => `${p[0]}-${p[1]}`;
    const back = iv.find((p) => p[0]! > p[1]!);
    if (back) return `An interval can't end before it starts: ${name(back)}.`;
    const out = iv.find((p) => p[0]! < field.min || p[1]! > field.max);
    if (out) return `Keep the numbers from ${num(field.min)} to ${num(field.max)}: ${name(out)}.`;
    if (iv.length > field.count[1]) return `Keep it to ${field.count[1]} intervals.`;
    if (iv.length < field.count[0]) return `Give at least ${field.count[0]} interval${field.count[0] === 1 ? "" : "s"}.`;
    return null;
  }
  if (field.kind === "graph") {
    const g = value as { nodes: number; edges: number[][] } | undefined;
    if (!g || !Array.isArray(g.edges)) return "Give the graph's edges.";
    const sep = field.directed ? ">" : "-";
    const name = (e: number[]) => `${e[0]}${sep}${e[1]}${field.weighted ? `:${num(e[2]!)}` : ""}`;
    if (g.nodes > field.nodes[1]) return `Number the nodes 0 to ${field.nodes[1] - 1}: ${g.nodes - 1} is too big.`;
    const loop = g.edges.find((e) => e[0] === e[1]);
    if (loop) return `An edge needs two different nodes: ${name(loop)}.`;
    if (field.weighted) {
      const [lo, hi] = field.weights ?? [1, 99];
      const bad = g.edges.find((e) => !(e[2]! >= lo && e[2]! <= hi));
      if (bad) return `Weights go from ${num(lo)} to ${num(hi)}: ${name(bad)}.`;
    }
    const key = (e: number[]) => (field.directed ? `${e[0]}>${e[1]}` : `${Math.min(e[0]!, e[1]!)}-${Math.max(e[0]!, e[1]!)}`);
    const twice = g.edges.find((e, i) => g.edges.findIndex((f) => key(f) === key(e)) !== i);
    if (twice) return `${name(twice).split(":")[0]} appears twice.`;
    if (g.edges.length > field.edges[1]) return `Keep it to ${field.edges[1]} edges.`;
    if (g.edges.length < field.edges[0]) return `Give at least ${field.edges[0]} edge${field.edges[0] === 1 ? "" : "s"}.`;
    if (g.nodes < field.nodes[0]) return `Give at least ${field.nodes[0]} node${field.nodes[0] === 1 ? "" : "s"}.`;
    return null;
  }
  if (field.kind === "grid") {
    if (!Array.isArray(value)) return "Give the grid's rows.";
    const rows = value as string[];
    const allowed = [...field.cells];
    const bad = rows.join("").split("").find((ch) => !allowed.includes(ch));
    if (bad !== undefined) return `Use only ${allowed.slice(0, -1).join(", ")}${allowed.length > 1 ? " and " : ""}${allowed.at(-1)}: “${bad}” isn't one.`;
    if (rows.length > field.rows[1]) return `Keep it to ${field.rows[1]} rows.`;
    if (rows.length < field.rows[0]) return `Give at least ${field.rows[0]} row${field.rows[0] === 1 ? "" : "s"}.`;
    const odd = rows.findIndex((r) => r.length !== rows[0]!.length);
    if (odd > 0) return `Every row needs the same length: row ${odd + 1} has ${rows[odd]!.length} cell${rows[odd]!.length === 1 ? "" : "s"}, row 1 has ${rows[0]!.length}.`;
    if (rows[0]!.length > field.cols[1]) return `Keep each row to ${field.cols[1]} cells.`;
    if (rows[0]!.length < field.cols[0]) return `Give each row at least ${field.cols[0]} cell${field.cols[0] === 1 ? "" : "s"}.`;
    return null;
  }
  if (field.kind === "words") {
    if (!Array.isArray(value)) return "Give some words.";
    const words = value as string[];
    const bad = words.find((w) => !/^[a-z]+$/.test(w));
    if (bad !== undefined) return `Use the letters a to z only: “${bad}” has something else.`;
    const long = words.find((w) => w.length > field.wordLength[1]);
    if (long !== undefined) return `Keep each word to ${field.wordLength[1]} letters: “${long}” has ${long.length}.`;
    const short = words.find((w) => w.length < field.wordLength[0]);
    if (short !== undefined) return `Make each word at least ${field.wordLength[0]} letters: “${short}” is shorter.`;
    const twice = words.find((w, i) => words.indexOf(w) !== i);
    if (twice !== undefined) return `“${twice}” appears twice.`;
    if (words.length > field.count[1]) return `Keep it to ${field.count[1]} words.`;
    if (words.length < field.count[0]) return `Give at least ${field.count[0]} word${field.count[0] === 1 ? "" : "s"}.`;
    return null;
  }
  if (field.kind === "tree") {
    if (!Array.isArray(value)) return "Give the tree's values in level order.";
    const tokens = value as (number | null)[];
    if (tokens.length && tokens[0] === null) return "The first value is the root, so it can't be null.";
    const out = tokens.find((v) => v !== null && (v < field.min || v > field.max));
    if (out !== undefined && out !== null) return `Keep each value between ${num(field.min)} and ${num(field.max)}: ${num(out)} is outside.`;
    const count = tokens.filter((v) => v !== null).length;
    if (count > field.nodes[1]) return `Keep it to ${field.nodes[1]} nodes so the tree fits.`;
    if (count < field.nodes[0]) return `Give at least ${field.nodes[0]} node${field.nodes[0] === 1 ? "" : "s"}.`;
    // Each value fills a free child slot under a node above it; every node that isn't null opens two more.
    let open = 1;
    for (const v of tokens) {
      if (open === 0) return v === null ? "A null has no node above it to hang from." : `${v} has no node above it to hang from.`;
      open += v === null ? -1 : 1;
    }
    return null;
  }
  if (field.kind === "text") {
    const brackets = field.alphabet === "brackets";
    const unit = brackets ? "bracket" : "letter";
    if (typeof value !== "string") return `Give some ${unit}s.`;
    const bad = [...value].find((ch) => (brackets ? !"()[]{}".includes(ch) : ch < "a" || ch > "z"));
    if (bad !== undefined) return brackets ? `Use only the brackets ( ) [ ] { }: “${bad}” isn't one.` : `Use the letters a to z only: “${bad}” isn't one.`;
    if (value.length > field.length[1]) return `Keep it to ${field.length[1]} ${unit}s so every cell fits.`;
    if (value.length < field.length[0]) return `Give at least ${field.length[0]} ${unit}${field.length[0] === 1 ? "" : "s"}.`;
    return null;
  }
  if (field.kind === "int") {
    if (typeof value !== "number" || !Number.isInteger(value)) return "Give a whole number.";
    return value < field.min || value > field.max ? `Keep it between ${num(field.min)} and ${num(field.max)}.` : null;
  }
  if (!Array.isArray(value) || value.some((v) => typeof v !== "number" || !Number.isInteger(v))) return "Give whole numbers.";
  const xs = value as number[];
  const [least, most] = field.length;
  if (xs.length > most) return `Keep it to ${most} numbers so every cell fits.`;
  if (xs.length < least) return `Give at least ${least} number${least === 1 ? "" : "s"}.`;
  const out = xs.find((x) => x < field.min || x > field.max);
  if (out !== undefined) return `Keep each number between ${num(field.min)} and ${num(field.max)}: ${num(out)} is outside.`;
  if (field.sorted) {
    const i = xs.findIndex((x, k) => k > 0 && x < xs[k - 1]!);
    if (i > 0) return `The numbers need to be sorted: ${num(xs[i - 1]!)} comes before ${num(xs[i]!)}.`;
  }
  if (field.distinct) {
    const twice = xs.find((x, k) => xs.indexOf(x) !== k);
    if (twice !== undefined) return `Each number can appear once: ${num(twice)} is there twice.`;
  }
  return null;
}

/** Reads the custom input form. Nothing runs until every field reads cleanly. */
export function parseInput(spec: InputSpec, raw: Record<string, string>): Parsed {
  const value: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  for (const [name, field] of Object.entries(spec)) {
    const text = (raw[name] ?? "").trim();
    if (field.kind === "text") {
      value[name] = text;
    } else if (field.kind === "graph") {
      const sep = field.directed ? ">" : "-";
      const edge = new RegExp(`^(\\d+)${sep}(\\d+)(?::(-?\\d+))?$`);
      const parts = text ? text.split(/[\s,]+/).filter(Boolean) : [];
      const edges: number[][] = [];
      let top = -1;
      let bad: string | null = null;
      for (const p of parts) {
        if (/^\d+$/.test(p)) {
          top = Math.max(top, Number(p));
          continue;
        }
        const m = edge.exec(p);
        if (!m) {
          bad = `“${p}” isn't an edge like 0${sep}1${field.weighted ? ":4" : ""}.`;
          break;
        }
        if (field.weighted && m[3] === undefined) {
          bad = `“${p}” needs a weight, like ${m[1]}${sep}${m[2]}:4.`;
          break;
        }
        const e = [Number(m[1]), Number(m[2])];
        if (field.weighted) e.push(Number(m[3]));
        edges.push(e);
        top = Math.max(top, e[0]!, e[1]!);
      }
      if (bad) {
        errors[name] = bad;
        continue;
      }
      value[name] = { nodes: top + 1, edges };
    } else if (field.kind === "intervals") {
      const parts = text ? text.split(/[\s,]+/).filter(Boolean) : [];
      const bad = parts.find((p) => !/^\d+-\d+$/.test(p));
      if (bad !== undefined) {
        errors[name] = `“${bad}” isn't an interval like 1-3.`;
        continue;
      }
      value[name] = parts.map((p) => p.split("-").map(Number));
    } else if (field.kind === "grid") {
      value[name] = text ? text.split(/[\s,/]+/).filter(Boolean) : [];
    } else if (field.kind === "words") {
      value[name] = text ? text.split(/[\s,]+/).filter(Boolean) : [];
    } else if (field.kind === "tree") {
      const parts = text ? text.split(/[\s,]+/).filter(Boolean) : [];
      const bad = parts.find((p) => p.toLowerCase() !== "null" && !WHOLE.test(p));
      if (bad !== undefined) {
        errors[name] = `“${bad}” isn't a whole number or null.`;
        continue;
      }
      const tokens = parts.map((p) => (p.toLowerCase() === "null" ? null : Number(p)));
      while (tokens.length && tokens.at(-1) === null) tokens.pop();
      value[name] = tokens;
    } else if (field.kind === "int") {
      if (!WHOLE.test(text)) {
        errors[name] = text ? `“${text}” isn't a whole number.` : "Give a whole number.";
        continue;
      }
      value[name] = Number(text);
    } else {
      const parts = text ? text.split(/[\s,]+/).filter(Boolean) : [];
      const bad = parts.find((p) => !WHOLE.test(p));
      if (bad !== undefined) {
        errors[name] = `“${bad}” isn't a whole number.`;
        continue;
      }
      value[name] = parts.map(Number);
    }
    const p = problem(field, value[name]);
    if (p) errors[name] = p;
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

/** The form's text for a value, so a preset can open in the custom input form. */
export function formatInput(spec: InputSpec, value: Record<string, unknown>): Record<string, string> {
  const graph = (f: Extract<Field, { kind: "graph" }>, v: { nodes: number; edges: number[][] } | undefined) => {
    if (!v) return "";
    const sep = f.directed ? ">" : "-";
    const used = new Set(v.edges.flatMap((e) => [e[0], e[1]]));
    const lone = Array.from({ length: v.nodes }, (_, i) => i).filter((i) => !used.has(i));
    return [...v.edges.map((e) => `${e[0]}${sep}${e[1]}${f.weighted ? `:${e[2]}` : ""}`), ...lone.map(String)].join(", ");
  };
  const show = (f: Field, v: unknown): string =>
    f.kind === "graph" ? graph(f, v as { nodes: number; edges: number[][] }) :
    f.kind === "intervals" ? ((v as number[][]) ?? []).map((p) => `${p[0]}-${p[1]}`).join(", ") :
    f.kind === "ints" || f.kind === "words" ? ((v as unknown[]) ?? []).join(", ") : f.kind === "grid" ? ((v as string[]) ?? []).join(" ") : f.kind === "tree" ? ((v as (number | null)[]) ?? []).map((x) => (x === null ? "null" : String(x))).join(", ") : String(v ?? "");
  return Object.fromEntries(Object.entries(spec).map(([name, f]) => [name, show(f, value[name])]));
}

/** The input's fields as arguments: the run's own `args`, or every field in the order the spec lists them. Copies, so a listing can't change a preset. */
export function argsFor(spec: InputSpec, value: Record<string, unknown>, only?: string[]): unknown[] {
  return (only ?? Object.keys(spec)).map((name) => structuredClone(value[name]));
}

/** What a run should return on a preset: its own `expectByRun` entry, or the preset's `expect`. */
export function expectedFor(preset: { expect?: unknown; expectByRun?: Record<string, unknown> }, run: string): unknown {
  return preset.expectByRun && run in preset.expectByRun ? preset.expectByRun[run] : preset.expect;
}

/** A preset's problems against the spec, as "field: message". */
export function checkValue(spec: InputSpec, value: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const [name, field] of Object.entries(spec)) {
    if (!(name in value)) out.push(`${name}: missing`);
    else {
      const p = problem(field, value[name]);
      if (p) out.push(`${name}: ${p}`);
    }
  }
  return out;
}
