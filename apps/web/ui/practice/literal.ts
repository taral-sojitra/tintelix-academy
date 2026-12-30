import type { Lang } from "../dsa/CodePanel";

/** A value as the shown language writes it: null or None, true or True, objects as TypeScript objects or Python dicts. */
export function literal(v: unknown, lang: Lang): string {
  const py = lang === "py";
  if (v === null || v === undefined) return py ? "None" : "null";
  if (typeof v === "boolean") return py ? (v ? "True" : "False") : String(v);
  if (typeof v === "string") return py ? `'${v}'` : JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map((x) => literal(x, lang)).join(", ")}]`;
  if (typeof v === "object") {
    const parts = Object.entries(v as Record<string, unknown>).map(([k, x]) => `${py ? `'${k}'` : k}: ${literal(x, lang)}`);
    return py ? `{${parts.join(", ")}}` : `{ ${parts.join(", ")} }`;
  }
  return String(v);
}
