// @vitest-environment jsdom
import { render } from "@testing-library/react";
import type { AppView } from "@tintelix/schema";
import { AppScreen } from "./AppScreen";

const cards: AppView = { kind: "cards", url: "shop.tintelix.app/products", title: "Products", fields: { title: "name", meta: "category", amount: "price" } };
const result = (n: number) => ({ columns: ["name", "category", "price"], rows: Array.from({ length: n }, (_, i) => [`Item ${i + 1}`, "Home", i === 0 ? "2499.00" : 249900]) });

describe("AppScreen", () => {
  it("builds product cards from the named columns, with prices in rupees", () => {
    const { container } = render(<AppScreen view={cards} result={result(2)} />);
    expect(container.querySelector(".app-url")!.textContent).toBe("shop.tintelix.app/products");
    const first = container.querySelector(".app-card")!;
    expect(first.querySelector(".app-title")!.textContent).toBe("Item 1");
    expect(first.querySelector(".app-meta")!.textContent).toBe("Home");
    expect(first.querySelector(".app-amount")!.textContent).toBe("₹2,499");
    expect(container.querySelectorAll(".app-amount")[1]!.textContent).toBe("₹2,49,900");
  });

  it("names its kind on the screen with a class of its own, not the card grid's or the list's", () => {
    const { container } = render(<AppScreen view={cards} result={result(2)} />);
    const root = container.firstElementChild!;
    expect([...root.classList]).toEqual(["app-screen", "app-kind-cards"]);
    expect(container.querySelectorAll(".app-cards")).toHaveLength(1);
  });

  it("shows 12 items, then says how many more", () => {
    const { container } = render(<AppScreen view={cards} result={result(15)} />);
    expect(container.querySelectorAll(".app-card")).toHaveLength(12);
    expect(container.querySelector(".app-more")!.textContent).toBe("and 3 more");
  });

  it("renders a list with one row per result row", () => {
    const { container } = render(<AppScreen view={{ ...cards, kind: "list" }} result={result(3)} />);
    expect(container.querySelectorAll(".app-list li")).toHaveLength(3);
  });

  it("says so when the query returns nothing", () => {
    const { container } = render(<AppScreen view={cards} result={result(0)} />);
    expect(container.querySelector(".app-empty")!.textContent).toBe("Nothing to show.");
  });

  describe("report", () => {
    const report: AppView = { kind: "report", url: "admin.tintelix.app/reports/status", title: "Orders by status", fields: { title: "status", amount: "orders" }, unit: "number" };
    const rows = (pairs: [string, unknown][]) => ({ columns: ["status", "orders"], rows: pairs.map(([a, b]) => [a, b]) });
    const widths = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>(".app-bar-fill")].map((b) => b.style.width);

    it("draws a bar per row, the widest amount full width and the rest in proportion", () => {
      const { container } = render(<AppScreen view={report} result={rows([["delivered", 32], ["shipped", 16], ["placed", "8"]])} />);
      expect(container.querySelectorAll(".app-report li")).toHaveLength(3);
      expect(widths(container)).toEqual(["100%", "50%", "25%"]);
      expect([...container.querySelectorAll(".app-report .app-title")].map((t) => t.textContent)).toEqual(["delivered", "shipped", "placed"]);
    });

    it("prints a count as a number and money in rupees", () => {
      const { container } = render(<AppScreen view={report} result={rows([["delivered", 1500]])} />);
      expect(container.querySelector(".app-amount")!.textContent).toBe("1,500");
      const money = render(<AppScreen view={{ ...report, unit: undefined }} result={rows([["delivered", "148198.00"]])} />);
      expect(money.container.querySelector(".app-amount")!.textContent).toBe("₹1,48,198");
    });

    it("report bars never go below 0 or past the widest, and a missing amount says NULL with no bar", () => {
      const { container } = render(<AppScreen view={report} result={rows([["a", 10], ["b", -5], ["c", null]])} />);
      expect(widths(container)).toEqual(["100%", "0%"]);
      const c = container.querySelectorAll(".app-report li")[2]!;
      expect(c.querySelector(".app-amount")!.textContent).toBe("NULL");
      expect(c.querySelector(".app-bar-fill")).toBeNull();
    });

    it("draws empty bars, not broken ones, when every amount is 0", () => {
      const { container } = render(<AppScreen view={report} result={rows([["a", 0], ["b", "0.00"]])} />);
      expect(widths(container)).toEqual(["0%", "0%"]);
    });

    it("hides the bars from screen readers, which read the label and the number", () => {
      const { container } = render(<AppScreen view={report} result={rows([["a", 3]])} />);
      expect(container.querySelector(".app-bar-track")!.getAttribute("aria-hidden")).toBe("true");
    });

    it("shows 12 bars, then says how many more", () => {
      const many = rows(Array.from({ length: 14 }, (_, i) => [`s${i}`, i + 1] as [string, unknown]));
      const { container } = render(<AppScreen view={report} result={many} />);
      expect(container.querySelectorAll(".app-report li")).toHaveLength(12);
      expect(container.querySelector(".app-more")!.textContent).toBe("and 2 more");
    });
  });

  it("prints list amounts as plain numbers when the unit says so", () => {
    const { container } = render(<AppScreen view={{ ...cards, kind: "list", unit: "number" }} result={result(1)} />);
    expect(container.querySelector(".app-amount")!.textContent).toBe("2,499");
  });

  describe("form", () => {
    const form: AppView = { kind: "form", url: "admin.tintelix.app/products/new", title: "Product saved", fields: { title: "name", amount: "price" } };
    const saved = { columns: ["id", "name", "price", "category"], rows: [[16, "Desk Mat", "799.00", null]] };

    it("shows the first row's columns as labelled fields, in order, money as rupees", () => {
      const { container } = render(<AppScreen view={form} result={saved} />);
      expect([...container.querySelectorAll(".app-field-label")].map((x) => x.textContent)).toEqual(["id", "name", "price", "category"]);
      expect([...container.querySelectorAll(".app-field-value")].map((x) => x.textContent)).toEqual(["16", "Desk Mat", "₹799", "NULL"]);
    });

    it("says how many more rows came back than the form shows", () => {
      const { container } = render(<AppScreen view={form} result={{ ...saved, rows: [...saved.rows, [17, "Bookmark", "99.00", "Books"]] }} />);
      expect(container.querySelectorAll(".app-form")).toHaveLength(1);
      expect(container.querySelector(".app-more")!.textContent).toBe("and 1 more");
    });

    it("says nothing came back when there's no row to show", () => {
      const { container } = render(<AppScreen view={form} result={{ ...saved, rows: [] }} />);
      expect(container.querySelector(".app-empty")!.textContent).toBe("Nothing to show.");
    });
  });
});
