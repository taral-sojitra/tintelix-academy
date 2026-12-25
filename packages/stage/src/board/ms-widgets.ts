import type { Outputs } from "@tintelix/schema";
import { formatOutput } from "@tintelix/schema/format";
import type { Custom } from "./widgets";

const num = (d: Outputs, name: string, fallback: number) => (Number.isFinite(d[name]) ? d[name]! : fallback);
const setText = (el: Element, text: string) => {
  if (el.textContent !== text) el.textContent = text;
};
const plain = (v: number) => formatOutput("n", v);

/** The changes grid holds at most this many cells: a busy week for one shop. */
const CHG_MAX = 40;

/** `count` of the cells 0 to n − 1, scattered through the grid: steps of a stride that shares no factor with n. */
function scatter(n: number, count: number): Set<number> {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const stride = [7, 11, 13, 3, 1].find((s) => gcd(s, n) === 1)!;
  return new Set(Array.from({ length: count }, (_, k) => (3 + k * stride) % n));
}

/** "Product" as each context sees it; together, the one shared model's fields. */
const CONTEXTS: [string, string[]][] = [
  ["Catalog", ["name", "photos", "description"]],
  ["Stock", ["SKU", "count"]],
  ["Shipping", ["weight", "size"]],
  ["Payments", ["price", "GST rate"]],
];

/** Custom widgets for the Microservices lessons, merged into the board's CUSTOM registry. */
export const MS_CUSTOM: Record<string, Custom> = {
  /**
   * The week's `changesPerWeek` changes, each showing how many services it touches: all 3 layers when
   * `split` is 0; split by capability, `crossPct` of them reach a second service, spread through the week.
   */
  changes: {
    html: (key) => `<div class="tx-ms-chg" data-w="${key}"><div class="tx-ms-chg-grid">${"<i></i>".repeat(CHG_MAX)}</div><p class="tx-calc-s tx-ms-chg-cap"></p></div>`,
    paint(root, d) {
      const n = Math.min(CHG_MAX, Math.max(1, Math.round(num(d, "changesPerWeek", 20))));
      const byLayer = Math.round(num(d, "split", 0)) === 0;
      const cross = Math.min(n, Math.max(0, Math.round((n * Math.min(100, Math.max(0, num(d, "crossPct", 0)))) / 100)));
      const crossing = scatter(n, cross);
      root.querySelectorAll<HTMLElement>(".tx-ms-chg-grid i").forEach((cell, i) => {
        cell.hidden = i >= n;
        const crosses = crossing.has(i);
        const touched = byLayer ? 3 : crosses ? 2 : 1;
        cell.className = `t${touched}`;
        setText(cell, String(touched));
      });
      setText(
        root.querySelector(".tx-ms-chg-cap")!,
        byLayer ? `${plain(n)} changes, each through all 3 layers: ${plain(3 * n)} deploys` : `${plain(cross)} of ${plain(n)} changes cross two areas: ${plain(n + cross)} deploys`,
      );
    },
  },
  /** "Product": one model shared by four teams (`contextStage` 0), or one per bounded context (1). */
  contexts: {
    html: (key) =>
      `<div class="tx-ms-ctx" data-w="${key}"><div class="tx-ms-ctx-card one"><b></b><p></p></div><div class="tx-ms-ctx-four">${CONTEXTS.map(() => `<div class="tx-ms-ctx-card"><b></b><p></p></div>`).join("")}</div></div>`,
    paint(root, d) {
      const split = Math.round(num(d, "contextStage", 0)) >= 1;
      const one = root.querySelector<HTMLElement>(".tx-ms-ctx-card.one")!;
      const four = root.querySelector<HTMLElement>(".tx-ms-ctx-four")!;
      one.hidden = split;
      four.hidden = !split;
      setText(one.querySelector("b")!, `Product · ${CONTEXTS.length} teams`);
      setText(one.querySelector("p")!, CONTEXTS.flatMap(([, f]) => f).join(" · "));
      four.querySelectorAll<HTMLElement>(".tx-ms-ctx-card").forEach((card, i) => {
        const [name, fields] = CONTEXTS[i]!;
        setText(card.querySelector("b")!, name);
        setText(card.querySelector("p")!, fields.join(" · "));
      });
    },
  },
};
