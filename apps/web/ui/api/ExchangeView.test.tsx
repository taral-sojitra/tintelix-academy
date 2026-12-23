// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { createShop, parseRequests, type Exchange } from "@tintelix/api";
import { ApiReference } from "./ApiReference";
import { ExchangeList, ExchangeView } from "./ExchangeView";

const exchange = (text: string): Exchange => {
  const p = parseRequests(text);
  if (!p.ok) throw new Error(p.message);
  const request = p.requests[0]!;
  return { request, response: createShop().handle(request) };
};

const IN_PAGE = "Browsers write Origin and the Access-Control-Request headers themselves, so this request was answered inside the page, as the shop would see it from another site. It isn't in your Network tab.";

describe("ExchangeList", () => {
  it("says when a request waited", () => {
    const p = parseRequests("GET /v1/products/3\n\n### wait 10s\nGET /v1/products/5");
    if (!p.ok) throw new Error(p.message);
    const shop = createShop();
    const exchanges = p.requests.map((request) => ({ request, response: shop.handle(request) }));
    const { container } = render(<ExchangeList exchanges={exchanges} part="request" />);
    expect(container.textContent).toContain("Request 2: GET /v1/products/5, after a 10 s wait");
  });
});

describe("ExchangeView", () => {
  it("says when a request only a browser could write was answered in the page", () => {
    expect(render(<ExchangeView exchange={exchange("GET /v1/products/3\nOrigin: https://quiz.example")} part="request" />).container.textContent).toContain(IN_PAGE);
    expect(render(<ExchangeView exchange={exchange("GET /v1/products/3")} part="request" />).container.textContent).not.toContain("answered inside the page");
  });

  it("shows the reply's status line, headers and pretty body", () => {
    const { container } = render(<ExchangeView exchange={exchange("GET /v1/products/3")} part="response" />);
    const status = container.querySelector(".api-status")!;
    expect([status.textContent, status.className]).toEqual(["200 OK", "api-status st-2"]);
    expect(container.querySelector(".api-headers dt")!.textContent).toBe("Content-Type");
    expect(container.querySelector(".api-body")!.textContent).toContain('  "name": "Power Bank",');
  });

  it("colours a 404 as the request's fault", () => {
    const { container } = render(<ExchangeView exchange={exchange("GET /v1/products/99")} part="response" />);
    expect(container.querySelector(".api-status")!.className).toBe("api-status st-4");
  });

  it("shows the request as the browser sent it", () => {
    const { container } = render(<ExchangeView exchange={exchange("GET /v1/products?category=Books")} part="request" host="localhost:3000" />);
    expect(container.querySelector(".api-msg")!.textContent).toBe("GET /sandbox/api/v1/products?category=Books HTTP/1.1\nHost: localhost:3000");
  });

  it("folds every exchange but the last", () => {
    const { container } = render(<ExchangeList exchanges={[exchange("GET /v1/products/1"), exchange("GET /v1/products/99")]} part="response" />);
    expect(container.querySelectorAll("details")).toHaveLength(1);
    expect(container.querySelector("summary")!.textContent).toBe("Reply 1: 200 OK");
    expect(screen.getByText("Reply 2: 404 Not Found")).toBeTruthy();
  });
});

describe("ApiReference", () => {
  it("lists every endpoint with what it does", () => {
    render(<ApiReference />);
    expect(screen.getByText("/v1/customers/{id}/orders", { exact: false })).toBeTruthy();
    expect(screen.getByText("Lists the products. Filters: category, q, min_price, max_price, in_stock. Pages with sort, limit, cursor or offset.")).toBeTruthy();
  });
});
