import { LIST_PARAMS, PAGING } from "./params";
import { RPC_ENDPOINTS } from "./rpc";
import type { ShopOptions } from "./shop";

/** One endpoint of the shop API, as its docs list it. */
export interface Endpoint {
  method: string;
  path: string;
  /** What it does, as a lowercase verb phrase that finishes "this endpoint …": "gets one product". */
  does: string;
  /** Anything more a caller should know, such as the query values it reads. */
  note?: string;
}

/** A list's line: the filters it takes from LIST_PARAMS, then its paging. */
function listNote(template: string): string {
  const filters = LIST_PARAMS[template]!.map((p) => p.name).filter((n) => !PAGING.includes(n));
  return `${filters.length ? `Filters: ${filters.join(", ")}. ` : ""}Pages with sort, limit, cursor or offset.`;
}

/**
 * Every endpoint a shop has, in the order its docs list them: the plain shop's, and /v2's in a shop with versioning.
 * A test keeps this and the router in step.
 */
export function endpoints(options: ShopOptions = {}): Endpoint[] {
  return [
    { method: "GET", path: "/v1/products", does: "lists the products", note: listNote("/v1/products") },
    { method: "QUERY", path: "/v1/products", does: "searches the products with a JSON body", note: "Filters: category, min_price, max_price, in_stock." },
    { method: "GET", path: "/v1/products/{id}", does: "gets one product" },
    ...(options.versioning
      ? [
          { method: "GET", path: "/v2/products", does: "lists the products, prices in paise", note: `${listNote("/v2/products")} min_price and max_price are in paise too.` },
          { method: "GET", path: "/v2/products/{id}", does: "gets one product, its price in paise" },
        ]
      : []),
    { method: "GET", path: "/v1/customers", does: "lists the customers", note: listNote("/v1/customers") },
    { method: "POST", path: "/v1/customers", does: "creates a customer", note: "Send JSON with name and email." },
    { method: "GET", path: "/v1/customers/{id}", does: "gets one customer" },
    { method: "PUT", path: "/v1/customers/{id}", does: "replaces a customer", note: "Send every field: what you leave out goes back to its default." },
    { method: "PATCH", path: "/v1/customers/{id}", does: "changes part of a customer", note: "Send only what changes, as a merge patch." },
    { method: "DELETE", path: "/v1/customers/{id}", does: "deletes a customer", note: "Only customers with no orders." },
    { method: "GET", path: "/v1/customers/{id}/orders", does: "lists one customer's orders", note: listNote("/v1/customers/{id}/orders") },
    { method: "GET", path: "/v1/reports/sales", does: "gets monthly sales, for staff", note: "Send Authorization: Bearer and a staff token." },
    { method: "GET", path: "/v1/orders", does: "lists the orders", note: listNote("/v1/orders") },
    { method: "GET", path: "/v1/orders/{id}", does: "gets one order and its items" },
    ...(options.oauth
      ? [
          { method: "POST", path: "/oauth/token", does: "swaps a sign-in code, a refresh token or a client's secret for an access token", note: "Send a form: grant_type and its fields." },
          { method: "GET", path: "/v1/me", does: "gets the signed-in customer", note: "Needs a token with the profile scope." },
          { method: "PATCH", path: "/v1/me", does: "changes the signed-in customer", note: "Needs a token with profile:write." },
          { method: "GET", path: "/v1/me/orders", does: "lists the signed-in customer's orders", note: `${listNote("/v1/me/orders")} Needs a token with orders:read.` },
        ]
      : []),
    ...(options.apiKeys
      ? [
          { method: "GET", path: "/v1/keys/current", does: "says which app's key this is and how much of today's quota it has used" },
          { method: "GET", path: "/v1/keys", does: "lists this app's keys", note: "Only their last four characters." },
          { method: "POST", path: "/v1/keys", does: "makes a new key for this app", note: "The whole key is in this reply only." },
          { method: "DELETE", path: "/v1/keys/{id}", does: "revokes one of this app's keys" },
        ]
      : []),
    ...(options.idempotency
      ? [
          { method: "POST", path: "/v1/payments", does: "pays for a placed order", note: "Send order_id and amount, with an Idempotency-Key so a retry can't pay twice. Keys are kept 24 hours." },
          { method: "GET", path: "/v1/payments/{id}", does: "gets one payment" },
          { method: "GET", path: "/v1/orders/{id}/payments", does: "lists one order's payments" },
        ]
      : []),
    ...(options.webhooks
      ? [
          {
            method: "POST",
            path: "/v1/webhooks",
            does: "registers a webhook endpoint",
            note: 'Send JSON: {"url": "https://hooks.example/shipping", "events": ["payment.captured"]}. The practice receivers: /shipping answers 200, /down 503, /slow takes 20 seconds, /flaky fails twice and then works.',
          },
          { method: "GET", path: "/v1/webhooks/{id}/deliveries", does: "lists what the shop sent an endpoint, and how each try went", note: "Each delivery's tries, when the next one is due, and the request the shop sent." },
        ]
      : []),
    ...(options.rpc ? RPC_ENDPOINTS.map((e) => ({ method: "POST", ...e })) : []),
    ...(options.graphql ? [{ method: "POST", path: "/graphql", does: "answers a GraphQL query", note: 'Send JSON: {"query": "{ product(id: 3) { name } }"}. Only the fields you ask for come back.' }] : []),
    { method: "GET", path: "/v1/openapi.json", does: "gets this API's OpenAPI document", note: "Every endpoint above, its parameters and its replies, as OpenAPI 3.2." },
  ];
}

/** The plain shop's endpoints. */
export const SHOP_API: Endpoint[] = endpoints();
