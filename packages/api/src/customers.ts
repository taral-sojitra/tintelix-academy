import type { CustomerRow } from "@tintelix/sql/shop";
import { header, type HttpRequest, type HttpResponse } from "./http";
import { readJson } from "./json";
import { problem } from "./reply";

/** One thing wrong with a field, as a validation error lists it. */
export interface FieldError {
  field: string;
  message: string;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * A request's JSON body, or the reply that turns it away: 415 for a missing or other Content-Type, 400 for no body or
 * JSON the shop can't read (with where and why), 422 for JSON that isn't an object.
 */
export function jsonBody(req: HttpRequest, example: string, types = ["application/json"]): { ok: true; value: Record<string, unknown> } | { ok: false; res: HttpResponse } {
  const type = header(req.headers, "Content-Type");
  if (type === undefined) return { ok: false, res: problem(415, "The body needs a Content-Type: application/json header, so the shop knows how to read it.") };
  const media = type.split(";")[0]!.trim();
  if (!types.includes(media.toLowerCase())) return { ok: false, res: problem(415, `The shop reads JSON bodies, and this one says it's ${media}. Send Content-Type: application/json.`) };
  if (!req.body.trim()) return { ok: false, res: problem(400, "The request has no body: send it as JSON.") };
  const read = readJson(req.body);
  if (!read.ok) return { ok: false, res: problem(400, `The body isn't valid JSON: line ${read.line}, column ${read.column}: ${read.message}.`) };
  if (!isObject(read.value)) return { ok: false, res: problem(422, `The body must be a JSON object, like ${example}.`) };
  return { ok: true, value: read.value };
}

const EMAIL = /^[^@\s]+@[^@\s]+$/;
type Fields = Pick<CustomerRow, "name" | "email" | "city" | "country">;

/**
 * A customer's fields from a body. "replace" (POST, PUT) wants the whole customer: what's left out is cleared, country
 * defaults to India. "patch" (PATCH) is a JSON merge patch onto `current`: only what's sent changes, null removes.
 */
export function customerFields(input: Record<string, unknown>, mode: "replace" | "patch", current?: Fields): { ok: true; fields: Fields } | { ok: false; errors: FieldError[] } {
  const errors: FieldError[] = [];
  const say = (field: string, message: string) => errors.push({ field, message });
  const has = (k: string) => Object.hasOwn(input, k);
  const out: Fields = mode === "patch" && current ? { ...current } : { name: "", email: "", city: null, country: "India" };

  for (const field of ["name", "email"] as const) {
    if (!has(field)) {
      if (mode === "replace") say(field, "is required");
      continue;
    }
    const v = input[field];
    if (v === null && mode === "patch") say(field, "can't be removed");
    else if (typeof v !== "string") say(field, "must be text");
    else if (!v.trim()) say(field, "can't be empty");
    else if (field === "email" && !EMAIL.test(v)) say(field, "must be an email address, like asha@example.com");
    else out[field] = v;
  }
  if (has("city")) {
    const v = input.city;
    if (v !== null && typeof v !== "string") say("city", "must be text or null");
    else out.city = v;
  }
  if (has("country")) {
    const v = input.country;
    if (v === null && mode === "patch") say("country", "can't be removed");
    else if (typeof v !== "string") say("country", "must be text");
    else if (!v.trim()) say("country", "can't be empty");
    else out.country = v;
  }
  return errors.length ? { ok: false, errors } : { ok: true, fields: out };
}

/** 422 listing every problem with a customer. */
export function customerProblems(errors: FieldError[]): HttpResponse {
  const n = errors.length;
  return problem(422, `The customer has ${n} problem${n === 1 ? "" : "s"}: ${errors.map((e) => `${e.field} ${e.message}`).join("; ")}.`, [], { errors });
}

/** The customer who already has this email, other than `self`; emails compare without regard to case. */
export const emailOwner = (customers: CustomerRow[], email: string, self?: number) => customers.find((c) => c.id !== self && c.email.toLowerCase() === email.toLowerCase());
