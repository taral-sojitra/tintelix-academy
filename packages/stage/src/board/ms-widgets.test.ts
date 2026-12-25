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
      ["Orders", "price · GST rate"],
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

const schema: BoardWidget = { kind: "custom", name: "schema" };
const schOut = (schemaStage: number) => ({ schemaStage, fixMin: 45, failedShipments: schemaStage === 1 ? 900 : 0, eventLagMs: 300, ordersMs: 20, shippingMs: 30, composeMs: 30 });
const schHead = (root: HTMLElement) => root.querySelector(".tx-ms-sch-head")!.textContent;
const schRows = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".tx-ms-sch-row")].map((r) => [r.querySelector("em")!.textContent, r.querySelector("span")!.textContent, r.classList.contains("bad") ? "bad" : "ok"]);
const schCap = (root: HTMLElement) => root.querySelector(".tx-ms-sch-cap")!.textContent;

describe("schema widget", () => {
  it("shows both services using the shared orders table and its address column", () => {
    const root = mount(schema, schOut(0));
    expect(schHead(root)).toBe("orders (id, address, total) · shared");
    expect(schRows(root)).toEqual([
      ["Orders", "INSERT INTO orders (id, address, total) …", "ok"],
      ["Shipping", "SELECT address FROM orders WHERE id = 7001", "ok"],
    ]);
    expect(schCap(root)).toBe("Orders writes it, Shipping reads it: one table, two teams");
  });

  it("breaks Shipping's query when Orders renames the column", () => {
    const root = mount(schema, schOut(1));
    expect(schHead(root)).toBe("orders (id, delivery_address, total) · shared");
    expect(schRows(root)[1]).toEqual(["Shipping", 'ERROR: column "address" does not exist', "bad"]);
    expect(schCap(root)).toBe("900 orders can't ship until the fix (45 min)");
  });

  it("keeps Orders' API answer the same once the table is private", () => {
    const root = mount(schema, schOut(2));
    expect(schHead(root)).toBe("orders (id, delivery_address, total) · Orders only");
    expect(schRows(root).map((r) => r[1])).toEqual(["GET /orders/7001", '{ "id": 7001, "address": "12 MG Road, Pune" }']);
    expect(schCap(root)).toBe("the table changed; the API's answer didn't");
  });

  it("updates Shipping's own copy from an AddressChanged event, a little later", () => {
    const root = mount(schema, schOut(3));
    expect(schRows(root).map((r) => r[1])).toEqual(['publishes AddressChanged { "orderId": 7001, … }', "updates its copy 300 ms later"]);
    expect(schCap(root)).toBe("for 300 ms the two copies differ");
  });

  it("answers the support screen by asking both services at once", () => {
    const root = mount(schema, schOut(4));
    expect(schRows(root).map((r) => r[1])).toEqual(["GET /orders/7001 · 20 ms", "GET /shipments?order=7001 · 30 ms"]);
    expect(schCap(root)).toBe("20 ms and 30 ms at once: 30 ms");
  });
});
