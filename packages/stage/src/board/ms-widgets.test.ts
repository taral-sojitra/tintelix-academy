// @vitest-environment jsdom
import type { BoardWidget } from "@tintelix/schema";
import { paintWidget, widgetHtml } from "./widgets";

function mount(w: BoardWidget, d: Record<string, number>, clock = 0): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = widgetHtml(w, "k");
  const root = host.querySelector<HTMLElement>('[data-w="k"]')!;
  paintWidget(root, w, d, clock);
  return root;
}

const changes: BoardWidget = { kind: "custom", name: "changes" };
const cells = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-chg-grid i")].filter((c) => !c.hidden).map((c) => c.textContent);
const chgCap = (root: HTMLElement) => root.querySelector(".tx-ms-chg-cap")!.textContent;

describe("changes widget", () => {
  it("split by layer, every one of the week's 20 changes goes through all 3 layers", () => {
    const root = mount(changes, { split: 0, changesPerWeek: 20, crossPct: 10 });
    expect(cells(root)).toEqual(Array(20).fill("3"));
    expect(chgCap(root)).toBe("20 changes, each through all 3 layers: 60 deploys");
  });

  it("split by capability, 2 of 20 changes cross two areas, spread through the week", () => {
    const root = mount(changes, { split: 1, changesPerWeek: 20, crossPct: 10 });
    const shown = cells(root);
    expect(shown).toHaveLength(20);
    const twos = shown.flatMap((c, i) => (c === "2" ? [i] : []));
    expect(twos).toHaveLength(2);
    expect(twos[1]! - twos[0]!).toBeGreaterThan(1);
    expect(shown.filter((c) => c === "1")).toHaveLength(18);
    expect(chgCap(root)).toBe("2 of 20 changes cross two areas: 22 deploys");
  });

  it("counts the same crossing changes as the model at 50% and 80%", () => {
    expect(cells(mount(changes, { split: 1, changesPerWeek: 20, crossPct: 50 })).filter((c) => c === "2")).toHaveLength(10);
    const root = mount(changes, { split: 1, changesPerWeek: 20, crossPct: 80 });
    expect(cells(root).filter((c) => c === "2")).toHaveLength(16);
    expect(chgCap(root)).toBe("16 of 20 changes cross two areas: 36 deploys");
  });

  it("stays inside its grid for out-of-range inputs", () => {
    expect(cells(mount(changes, { split: 1, changesPerWeek: 500, crossPct: 300 }))).toEqual(Array(40).fill("2"));
    expect(cells(mount(changes, { split: 1, changesPerWeek: 0, crossPct: -10 }))).toEqual(["1"]);
  });
});

const contexts: BoardWidget = { kind: "custom", name: "contexts" };
const visibleCards = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>(".tx-ms-ctx-card")].filter((c) => !c.hidden && !c.closest("[hidden]")).map((c) => [c.querySelector("b")!.textContent, c.querySelector("p")!.textContent]);

describe("contexts widget", () => {
  it("shows one Product, edited by 4 teams, with all 9 fields", () => {
    const cards = visibleCards(mount(contexts, { contextStage: 0 }));
    expect(cards).toHaveLength(1);
    expect(cards[0]![0]).toBe("Product · 4 teams");
    expect(cards[0]![1]!.split(" · ")).toHaveLength(9);
  });

  it("splits it into four contexts, each with only the fields it needs", () => {
    expect(visibleCards(mount(contexts, { contextStage: 1 }))).toEqual([
      ["Catalog", "name · photos · description"],
      ["Stock", "SKU · count"],
      ["Shipping", "weight · size"],
      ["Payments", "price · GST rate"],
    ]);
  });
});

describe("changes widget spread", () => {
  it("scatters the crossing changes instead of lining them up in a column", () => {
    const columns = (crossPct: number) =>
      new Set(cells(mount(changes, { split: 1, changesPerWeek: 20, crossPct })).flatMap((c, i) => (c === "2" ? [i % 10] : [])));
    expect(columns(10).size).toBe(2);
    expect(columns(50).size).toBeGreaterThan(5);
  });
});
