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
});
