/** One endpoint of the shop API, as its docs list it. */
export interface Endpoint {
  method: string;
  path: string;
  /** What it does, as a lowercase verb phrase that finishes "this endpoint …": "gets one product". */
  does: string;
  /** Anything more a caller should know, such as the query values it reads. */
  note?: string;
}

/** Every endpoint the Tintelix Shop API has, in the order its docs list them. A test keeps this and the router in step. */
export const SHOP_API: Endpoint[] = [
  { method: "GET", path: "/v1/products", does: "lists the products", note: "?category= keeps one category." },
  { method: "GET", path: "/v1/products/{id}", does: "gets one product" },
  { method: "GET", path: "/v1/customers", does: "lists the customers" },
  { method: "GET", path: "/v1/customers/{id}", does: "gets one customer" },
  { method: "GET", path: "/v1/customers/{id}/orders", does: "lists one customer's orders" },
  { method: "GET", path: "/v1/orders", does: "lists the orders", note: "?status= keeps one status." },
  { method: "GET", path: "/v1/orders/{id}", does: "gets one order and its items" },
];
