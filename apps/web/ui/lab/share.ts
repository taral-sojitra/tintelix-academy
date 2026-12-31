import type { LabDesign, LabPart, LabPartKind, LabTraffic } from "@tintelix/schema";
import { clampTraffic, fitFree, FREE_START, type FreeState } from "./free";

/**
 * Share links: the design and its traffic as a short text code after the `#`, so nothing is stored
 * on a server. `v1~<traffic>~<parts>~<links>`, for example
 * `v1~r2500w500h0e40~u.24.174_l1.230.300_a3.436.174_d1.680.278~ul.la.ad`.
 */

const CODE: Record<LabPartKind, string> = { users: "u", lb: "l", gateway: "g", app: "a", cache: "c", db: "d", queue: "q", workers: "w", partner: "p" };
const KIND = Object.fromEntries(Object.entries(CODE).map(([k, c]) => [c, k])) as Record<string, LabPartKind>;
const NO_MACHINES = new Set<LabPartKind>(["users", "partner"]);
/** Longer than any real design's code; anything past it isn't one. */
const MAX_LENGTH = 2000;

export function encodeShare({ design, traffic }: FreeState): string {
  const t = clampTraffic(traffic);
  const traf = `r${t.reads}w${t.writes}h${Math.round(t.hitRate * 100)}${t.job ? `e${t.job.ms}` : ""}${t.flood ? `f${t.flood}` : ""}${t.partner ? `p${t.partner.slowMs}` : ""}`;
  const part = (p: LabPart) =>
    `${CODE[p.kind]}${NO_MACHINES.has(p.kind) ? "" : p.machines}${(p.shards ?? 1) > 1 ? `s${p.shards}` : ""}${p.limit ? "L" : ""}${p.breaker ? "B" : ""}.${Math.round(p.x)}.${Math.round(p.y)}`;
  const kindOf = (id: string) => design.parts.find((p) => p.id === id)?.kind;
  const links = design.links.map((l) => `${CODE[kindOf(l.from)!]}${CODE[kindOf(l.to)!]}`);
  // A design with no links ends in "-", not a bare "~": link finders keep a "-" but often drop a trailing "~".
  return `v1~${traf}~${design.parts.map(part).join("_")}~${links.join(".") || "-"}`;
}

const TRAFFIC = /^r(\d{1,7})w(\d{1,7})h(\d{1,3})(?:e(\d{1,6}))?(?:f(\d{1,7}))?(?:p(\d{1,6}))?$/;
const PART = /^([ulgacdqwp])(\d{1,2})?(?:s(\d))?(L)?(B)?\.(\d{1,4})\.(\d{1,4})$/;
const LINK = /^[ulgacdqwp]{2}$/;

/**
 * A link as a chat app may have left it: `%7E` for `~`, and punctuation stuck on the end. A full stop
 * isn't stripped: links use "." themselves, and stripping one would read a link cut off after a link's
 * full stop as a whole (smaller) design.
 */
function unmangle(hash: string): string | null {
  let text = hash.startsWith("#") ? hash.slice(1) : hash;
  try {
    text = decodeURIComponent(text);
  } catch {
    return null;
  }
  return text.replace(/[,;:!?)\]]+$/, "");
}

/** The design and traffic a link holds, repaired to free build's rules, or null when it can't be read. */
export function decodeShare(hash: string): FreeState | null {
  if (hash.length > MAX_LENGTH * 3) return null;
  const text = unmangle(hash);
  if (text === null || text.length > MAX_LENGTH) return null;
  // All three "~" are needed, so a link cut off inside its parts can't be read as a smaller design.
  const m = /^v1~([^~]*)~([^~]+)~([^~]*)$/.exec(text);
  if (!m) return null;
  const t = TRAFFIC.exec(m[1]!);
  if (!t) return null;
  const n = (s: string | undefined) => (s === undefined ? undefined : Number(s));
  const raw: LabTraffic = { reads: n(t[1])!, writes: n(t[2])!, hitRate: n(t[3])! / 100 };
  if (t[4] !== undefined) raw.job = { ms: n(t[4])!, noun: "email" };
  if (t[5] !== undefined) raw.flood = n(t[5])!;
  if (t[6] !== undefined) raw.partner = { slowMs: n(t[6])! };
  const traffic = clampTraffic(raw);

  const parts: LabPart[] = [];
  for (const token of m[2]!.split("_")) {
    const p = PART.exec(token);
    if (!p) return null;
    const kind = KIND[p[1]!]!;
    if (parts.some((q) => q.kind === kind)) return null;
    parts.push({
      id: kind,
      kind,
      machines: NO_MACHINES.has(kind) ? 0 : (n(p[2]) ?? 1),
      // Shard counts are clamped like every other number (1 to 8).
      ...(p[3] !== undefined && n(p[3])! > 1 ? { shards: Math.min(8, n(p[3])!) } : {}),
      ...(p[4] ? { limit: true } : {}),
      ...(p[5] ? { breaker: true } : {}),
      x: n(p[6])!,
      y: n(p[7])!,
    });
  }
  const links: LabDesign["links"] = [];
  // "-" (or nothing, as the first free-build links wrote it) means no links.
  if (m[3] && m[3] !== "-") {
    for (const token of m[3].split(".")) {
      if (!LINK.test(token)) return null;
      links.push({ from: KIND[token[0]!]!, to: KIND[token[1]!]! });
    }
  }
  const design = fitFree({ parts, links }, traffic);
  // The repair hands back the starting design itself only when the design can't be used at all (no Users, say).
  return design === FREE_START ? null : { design, traffic };
}
