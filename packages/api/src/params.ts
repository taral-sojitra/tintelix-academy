import type { HttpRequest, HttpResponse } from "./http";
import { problem } from "./reply";

/**
 * One query parameter, as the API describes it. The same table checks requests (here), and documents them (the
 * endpoint notes and the OpenAPI document), so what the docs say and what the shop accepts can't drift apart.
 */
export interface Param {
  name: string;
  type: "string" | "number" | "integer" | "boolean";
  enum?: string[];
  minimum?: number;
  maximum?: number;
  /** A value to show in the error when one won't do. */
  example?: string | number;
  /** What the parameter does, for the docs. */
  does: string;
}

const sortParam = (keys: string[]): Param => ({
  name: "sort",
  type: "string",
  enum: keys.flatMap((k) => [k, `-${k}`]),
  does: "What to sort by; a leading - sorts from highest to lowest. Ties are broken by id.",
});

/** The paging parameters every list takes, after its own filters. */
export const paging = (sortKeys: string[]): Param[] => [
  sortParam(sortKeys),
  { name: "limit", type: "integer", minimum: 1, maximum: 100, does: "How many items a page holds (20 if you don't say)." },
  { name: "cursor", type: "string", does: "Where the next page starts: copy it from next." },
  { name: "offset", type: "integer", minimum: 0, does: "How many items to skip, for numbered pages." },
];

export const PRODUCT_SORTS = ["id", "name", "price"];
const ORDER_SORTS = ["id", "ordered_at", "total"];

/** Each list's query parameters, by route template. */
export const LIST_PARAMS: Record<string, Param[]> = {
  "/v1/products": [
    { name: "category", type: "string", does: "Only products in this category." },
    { name: "q", type: "string", does: "Only products whose name contains this text, in any case." },
    { name: "min_price", type: "number", example: 500, does: "Only products costing at least this many rupees." },
    { name: "max_price", type: "number", example: 1000, does: "Only products costing at most this many rupees." },
    { name: "in_stock", type: "boolean", does: "true: only products in stock; false: only those out of stock." },
    ...paging(PRODUCT_SORTS),
  ],
  "/v1/customers": [
    { name: "city", type: "string", does: "Only customers in this city." },
    { name: "country", type: "string", does: "Only customers in this country." },
    ...paging(["id", "name", "signed_up"]),
  ],
  "/v1/orders": [
    { name: "status", type: "string", does: "Only orders with this status." },
    { name: "customer_id", type: "integer", example: 3, does: "Only this customer's orders." },
    ...paging(ORDER_SORTS),
  ],
  "/v1/customers/{id}/orders": paging(ORDER_SORTS),
  "/v1/me/orders": paging(ORDER_SORTS),
};
// /v2/products takes v1's parameters, with its price filters in paise like its prices.
LIST_PARAMS["/v2/products"] = LIST_PARAMS["/v1/products"]!.map((p) =>
  p.name === "min_price" || p.name === "max_price" ? { ...p, example: Number(p.example) * 100, does: p.does.replace("rupees", "paise") } : p,
);

/** The names of the paging parameters, which every list takes after its filters. */
export const PAGING = ["sort", "limit", "cursor", "offset"];

export type ParamValues = Record<string, string | number | boolean>;

/** The message for a value a parameter won't take, worded from its description. */
function refuse(p: Param): string {
  if (p.enum) return `${p.name} must be one of: ${p.enum.join(", ")}.`;
  if (p.type === "boolean") return `${p.name} must be true or false.`;
  if (p.type === "number") return `${p.name} must be a number, like ${p.example ?? 10}.`;
  if (p.minimum !== undefined && p.maximum !== undefined) return `${p.name} must be a whole number from ${p.minimum} to ${p.maximum}.`;
  if (p.minimum !== undefined) return `${p.name} must be a whole number, ${p.minimum} or more.`;
  return `${p.name} must be a whole number, like ${p.example ?? 1}.`;
}

/** The request's values for these parameters, checked against their description; unknown parameters are ignored. */
export function readParams(req: HttpRequest, params: Param[]): { ok: true; values: ParamValues } | { ok: false; res: HttpResponse } {
  const query = new Map(req.query);
  const values: ParamValues = {};
  for (const p of params) {
    const raw = query.get(p.name);
    if (raw === undefined) continue;
    let v: string | number | boolean | undefined;
    if (p.type === "string") v = raw;
    else if (p.type === "boolean") v = raw === "true" ? true : raw === "false" ? false : undefined;
    else if (p.type === "number") v = /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : undefined;
    else v = /^-?\d+$/.test(raw) ? Number(raw) : undefined;
    const outOfRange = typeof v === "number" && ((p.minimum !== undefined && v < p.minimum) || (p.maximum !== undefined && v > p.maximum));
    if (v === undefined || outOfRange || (p.enum && !p.enum.includes(String(v)))) return { ok: false, res: problem(400, refuse(p)) };
    values[p.name] = v;
  }
  return { ok: true, values };
}
