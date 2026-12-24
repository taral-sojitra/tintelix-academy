import type { ShopData } from "@tintelix/sql/shop";
import { header, type HttpRequest, type HttpResponse } from "./http";
import { readJson } from "./json";
import { reply } from "./reply";

/**
 * A small GraphQL server for the sandbox: queries only, no fragments or directives, over the shop's data. Errors use
 * graphql-js's wording, so what learners read here matches what real servers say. Resolvers are naive on purpose, one
 * database call per object field, and the count goes back in extensions.sqlQueries, so N+1 shows.
 */

interface Loc {
  line: number;
  column: number;
}
type Token = { kind: "punct" | "name" | "int" | "float" | "string" | "eof"; value: string } & Loc;
class GraphQLError extends Error {
  constructor(
    message: string,
    readonly loc?: Loc,
  ) {
    super(message);
  }
}

const PUNCT = new Set(["!", "$", "&", "(", ")", ":", "=", "@", "[", "]", "{", "|", "}"]);

function lex(source: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  let line = 1;
  let lineStart = 0;
  const at = (): Loc => ({ line, column: i - lineStart + 1 });
  while (i < source.length) {
    const c = source[i]!;
    if (c === "\n") {
      i++;
      line++;
      lineStart = i;
      continue;
    }
    if (c === " " || c === "\t" || c === "\r" || c === "," || c === "\uFEFF") {
      i++;
      continue;
    }
    if (c === "#") {
      while (i < source.length && source[i] !== "\n") i++;
      continue;
    }
    const loc = at();
    if (source.startsWith("...", i)) {
      out.push({ kind: "punct", value: "...", ...loc });
      i += 3;
      continue;
    }
    if (PUNCT.has(c)) {
      out.push({ kind: "punct", value: c, ...loc });
      i++;
      continue;
    }
    if (/[_A-Za-z]/.test(c)) {
      const m = /^[_A-Za-z][_0-9A-Za-z]*/.exec(source.slice(i))![0];
      out.push({ kind: "name", value: m, ...loc });
      i += m.length;
      continue;
    }
    if (/[-0-9]/.test(c)) {
      const m = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?/.exec(source.slice(i));
      if (!m) throw new GraphQLError(`Syntax Error: Invalid number, expected digit but got: "${source[i + 1] ?? "<EOF>"}".`, loc);
      out.push({ kind: m[2] || m[3] ? "float" : "int", value: m[0], ...loc });
      i += m[0].length;
      continue;
    }
    if (c === '"') {
      let value = "";
      i++;
      for (;;) {
        if (i >= source.length || source[i] === "\n") throw new GraphQLError("Syntax Error: Unterminated string.", at());
        const d = source[i]!;
        if (d === '"') break;
        if (d === "\\") {
          const e = source[i + 1];
          const simple: Record<string, string> = { '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };
          if (e && e in simple) {
            value += simple[e];
            i += 2;
          } else if (e === "u" && /^[0-9a-fA-F]{4}$/.test(source.slice(i + 2, i + 6))) {
            value += String.fromCharCode(parseInt(source.slice(i + 2, i + 6), 16));
            i += 6;
          } else throw new GraphQLError(`Syntax Error: Invalid character escape sequence: "\\${e ?? ""}".`, at());
          continue;
        }
        value += d;
        i++;
      }
      i++;
      out.push({ kind: "string", value, ...loc });
      continue;
    }
    throw new GraphQLError(`Syntax Error: Unexpected character: "${c}".`, loc);
  }
  out.push({ kind: "eof", value: "", ...at() });
  return out;
}

type Value =
  | { kind: "int" | "float" | "string" | "boolean" | "null" | "enum"; value: string; loc: Loc }
  | { kind: "variable"; name: string; loc: Loc }
  | { kind: "list"; items: Value[]; loc: Loc }
  | { kind: "object"; fields: { name: string; value: Value }[]; loc: Loc };
interface TypeNode {
  name: string;
  list: TypeNode | null;
  nonNull: boolean;
}
interface Field {
  kind: "field";
  alias: string | null;
  name: string;
  args: { name: string; value: Value; loc: Loc }[];
  selections: Selection[] | null;
  loc: Loc;
}
type Selection = Field | { kind: "fragment"; loc: Loc };
interface Operation {
  kind: "operation";
  type: string;
  name: string | null;
  variables: { name: string; type: TypeNode; default: Value | null; loc: Loc }[];
  selections: Selection[];
  loc: Loc;
}
type Definition = Operation | { kind: "fragment"; loc: Loc };

const describe = (t: Token) => (t.kind === "eof" ? "<EOF>" : t.kind === "punct" ? `"${t.value}"` : `${{ name: "Name", int: "Int", float: "Float", string: "String" }[t.kind]} "${t.value}"`);

function parse(source: string): Definition[] {
  const tokens = lex(source);
  let p = 0;
  const peek = () => tokens[p]!;
  const isPunct = (v: string) => peek().kind === "punct" && peek().value === v;
  const expectPunct = (v: string) => {
    if (!isPunct(v)) throw new GraphQLError(`Syntax Error: Expected "${v}", found ${describe(peek())}.`, peek());
    return tokens[p++]!;
  };
  const expectName = () => {
    if (peek().kind !== "name") throw new GraphQLError(`Syntax Error: Expected Name, found ${describe(peek())}.`, peek());
    return tokens[p++]!;
  };

  const parseType = (): TypeNode => {
    let t: TypeNode;
    if (isPunct("[")) {
      p++;
      const inner = parseType();
      expectPunct("]");
      t = { name: inner.name, list: inner, nonNull: false };
    } else t = { name: expectName().value, list: null, nonNull: false };
    if (isPunct("!")) {
      p++;
      t.nonNull = true;
    }
    return t;
  };

  const parseValue = (): Value => {
    const t = peek();
    if (t.kind === "punct" && t.value === "$") {
      p++;
      return { kind: "variable", name: expectName().value, loc: t };
    }
    if (t.kind === "punct" && t.value === "[") {
      p++;
      const items: Value[] = [];
      while (!isPunct("]")) {
        if (peek().kind === "eof") throw new GraphQLError(`Syntax Error: Expected "]", found <EOF>.`, peek());
        items.push(parseValue());
      }
      p++;
      return { kind: "list", items, loc: t };
    }
    if (t.kind === "punct" && t.value === "{") {
      p++;
      const fields: { name: string; value: Value }[] = [];
      while (!isPunct("}")) {
        const name = expectName().value;
        expectPunct(":");
        fields.push({ name, value: parseValue() });
      }
      p++;
      return { kind: "object", fields, loc: t };
    }
    if (t.kind === "int" || t.kind === "float" || t.kind === "string") {
      p++;
      return { kind: t.kind, value: t.value, loc: t };
    }
    if (t.kind === "name") {
      p++;
      if (t.value === "true" || t.value === "false") return { kind: "boolean", value: t.value, loc: t };
      if (t.value === "null") return { kind: "null", value: "null", loc: t };
      return { kind: "enum", value: t.value, loc: t };
    }
    throw new GraphQLError(`Syntax Error: Unexpected ${describe(t)}.`, t);
  };

  const parseSelections = (): Selection[] => {
    expectPunct("{");
    const out: Selection[] = [];
    do {
      const t = peek();
      if (t.kind === "punct" && t.value === "...") {
        p++;
        if (peek().kind === "name" && peek().value !== "on") p++;
        else {
          if (peek().kind === "name") {
            p++;
            expectName();
          }
          parseSelections();
        }
        out.push({ kind: "fragment", loc: t });
        continue;
      }
      const first = expectName();
      let alias: string | null = null;
      let name = first.value;
      if (isPunct(":")) {
        p++;
        alias = first.value;
        name = expectName().value;
      }
      const args: Field["args"] = [];
      if (isPunct("(")) {
        p++;
        do {
          const n = expectName();
          expectPunct(":");
          args.push({ name: n.value, value: parseValue(), loc: n });
        } while (!isPunct(")"));
        p++;
      }
      if (isPunct("@")) throw new GraphQLError("This sandbox's GraphQL server doesn't support directives.", peek());
      out.push({ kind: "field", alias, name, args, selections: isPunct("{") ? parseSelections() : null, loc: first });
    } while (!isPunct("}"));
    p++;
    return out;
  };

  const defs: Definition[] = [];
  do {
    const t = peek();
    if (t.kind === "punct" && t.value === "{") {
      defs.push({ kind: "operation", type: "query", name: null, variables: [], selections: parseSelections(), loc: t });
      continue;
    }
    if (t.kind === "name" && t.value === "fragment") {
      p++;
      expectName();
      expectName();
      expectName();
      parseSelections();
      defs.push({ kind: "fragment", loc: t });
      continue;
    }
    if (t.kind === "name" && ["query", "mutation", "subscription"].includes(t.value)) {
      p++;
      const name = peek().kind === "name" ? expectName().value : null;
      const variables: Operation["variables"] = [];
      if (isPunct("(")) {
        p++;
        do {
          const d = expectPunct("$");
          const vname = expectName().value;
          expectPunct(":");
          const type = parseType();
          let def: Value | null = null;
          if (isPunct("=")) {
            p++;
            def = parseValue();
          }
          variables.push({ name: vname, type, default: def, loc: d });
        } while (!isPunct(")"));
        p++;
      }
      defs.push({ kind: "operation", type: t.value, name, variables, selections: parseSelections(), loc: t });
      continue;
    }
    throw new GraphQLError(`Syntax Error: Unexpected ${describe(t)}.`, t);
  } while (peek().kind !== "eof");
  return defs;
}

/* The schema. */

type TypeRef = { kind: "named"; name: string } | { kind: "list"; of: TypeRef } | { kind: "nonNull"; of: TypeRef };
const t = (s: string): TypeRef => {
  if (s.endsWith("!")) return { kind: "nonNull", of: t(s.slice(0, -1)) };
  if (s.startsWith("[")) return { kind: "list", of: t(s.slice(1, -1)) };
  return { kind: "named", name: s };
};
const show = (r: TypeRef): string => (r.kind === "nonNull" ? `${show(r.of)}!` : r.kind === "list" ? `[${show(r.of)}]` : r.name);
const named = (r: TypeRef): string => (r.kind === "named" ? r.name : named(r.of));
const SCALARS = new Set(["Int", "Float", "String", "Boolean", "ID"]);

interface Ctx {
  db: ShopData;
  queries: number;
}
type Row = Record<string, unknown>;
interface FieldDef {
  type: TypeRef;
  args?: Record<string, { type: TypeRef; default?: unknown }>;
  resolve?: (parent: Row, args: Record<string, unknown>, ctx: Ctx) => unknown;
  /** The row's column, when it isn't the field's name. */
  from?: string;
}
/** Most nested fields a query may have below the top level, and most database calls it may make: real servers cap both. */
const MAX_DEPTH = 5;
const MAX_QUERIES = 1000;
const query = <T>(ctx: Ctx, run: () => T) => {
  if (++ctx.queries > MAX_QUERIES) throw new GraphQLError(`Query is too costly: it needs more than ${MAX_QUERIES} database queries, and this server stops there.`);
  return run();
};
/** A schema entry by name, never one of the properties every JS object has, like constructor. */
const own = <T>(table: Record<string, T>, name: string): T | undefined => (Object.hasOwn(table, name) ? table[name] : undefined);
const firstN = <T>(rows: T[], n: unknown) => (typeof n === "number" ? rows.slice(0, Math.max(0, n)) : rows);

const SCHEMA: Record<string, Record<string, FieldDef>> = {
  Query: {
    product: { type: t("Product"), args: { id: { type: t("Int!") } }, resolve: (_, a, c) => query(c, () => c.db.products.find((x) => x.id === a.id) ?? null) },
    products: {
      type: t("[Product!]!"),
      args: { category: { type: t("String") }, first: { type: t("Int"), default: 20 } },
      resolve: (_, a, c) => query(c, () => firstN(c.db.products.filter((x) => a.category == null || x.category === a.category), a.first)),
    },
    customer: { type: t("Customer"), args: { id: { type: t("Int!") } }, resolve: (_, a, c) => query(c, () => c.db.customers.find((x) => x.id === a.id) ?? null) },
    customers: {
      type: t("[Customer!]!"),
      args: { city: { type: t("String") }, first: { type: t("Int"), default: 20 } },
      resolve: (_, a, c) => query(c, () => firstN(c.db.customers.filter((x) => a.city == null || x.city === a.city), a.first)),
    },
    order: { type: t("Order"), args: { id: { type: t("Int!") } }, resolve: (_, a, c) => query(c, () => c.db.orders.find((x) => x.id === a.id) ?? null) },
  },
  Product: { id: { type: t("Int!") }, name: { type: t("String!") }, category: { type: t("String!") }, price: { type: t("Int!") }, stock: { type: t("Int!") } },
  Customer: {
    id: { type: t("Int!") },
    name: { type: t("String!") },
    email: { type: t("String!") },
    city: { type: t("String") },
    country: { type: t("String!") },
    signedUp: { type: t("String!"), from: "signed_up" },
    orders: { type: t("[Order!]!"), args: { first: { type: t("Int") } }, resolve: (p, a, c) => query(c, () => firstN(c.db.orders.filter((o) => o.customer_id === p.id), a.first)) },
  },
  Order: {
    id: { type: t("Int!") },
    orderedAt: { type: t("String!"), from: "ordered_at" },
    status: { type: t("String!") },
    total: { type: t("Int!") },
    coupon: { type: t("String") },
    customer: { type: t("Customer!"), resolve: (p, _, c) => query(c, () => c.db.customers.find((x) => x.id === p.customer_id)) },
    items: { type: t("[OrderItem!]!"), resolve: (p, _, c) => query(c, () => c.db.orderItems.filter((i) => i.order_id === p.id)) },
  },
  OrderItem: {
    product: { type: t("Product!"), resolve: (p, _, c) => query(c, () => c.db.products.find((x) => x.id === p.product_id)) },
    quantity: { type: t("Int!") },
    unitPrice: { type: t("Int!"), from: "unit_price" },
  },
};

/* Validation. */

function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1]!.toLowerCase() === b[j - 1]!.toLowerCase() ? 0 : 1));
  return d[a.length]![b.length]!;
}
/** graphql-js's "Did you mean" list: close names, closest first, at most five. */
function didYouMean(input: string, options: string[]): string {
  const limit = Math.floor(input.length * 0.4) + 1;
  const close = options
    .map((o) => [o, distance(input, o)] as const)
    .filter(([, d]) => d <= limit)
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([o]) => `"${o}"`);
  if (!close.length) return "";
  if (close.length === 1) return ` Did you mean ${close[0]}?`;
  if (close.length === 2) return ` Did you mean ${close[0]} or ${close[1]}?`;
  return ` Did you mean ${close.slice(0, -1).join(", ")}, or ${close.at(-1)}?`;
}

const literalProblem = (v: Value, type: TypeRef): string | null => {
  const base = named(type);
  if (v.kind === "variable") return null;
  if (v.kind === "null") return type.kind === "nonNull" ? `Expected value of type "${show(type)}", found null.` : null;
  if (base === "Int" && v.kind !== "int") return `Int cannot represent non-integer value: ${v.kind === "string" ? JSON.stringify(v.value) : "value" in v ? v.value : "[…]"}`;
  if (base === "String" && v.kind !== "string") return `String cannot represent a non string value: ${"value" in v ? v.value : "[…]"}`;
  return null;
};

function validate(op: Operation, defs: Definition[]): GraphQLError[] {
  const errors: GraphQLError[] = [];
  if (op.type !== "query") errors.push(new GraphQLError(`This sandbox's GraphQL schema has queries only: no ${op.type} type.`, op.loc));
  for (const d of defs) if (d.kind === "fragment") errors.push(new GraphQLError("This sandbox's GraphQL server doesn't support fragments: list the fields instead.", d.loc));
  const declared = new Map(op.variables.map((v) => [v.name, v]));
  let tooDeep = false;
  const walk = (selections: Selection[], typeName: string, depth = 0) => {
    const fields = SCHEMA[typeName]!;
    for (const s of selections) {
      if (s.kind === "fragment") {
        errors.push(new GraphQLError("This sandbox's GraphQL server doesn't support fragments: list the fields instead.", s.loc));
        continue;
      }
      if (depth > MAX_DEPTH) {
        if (!tooDeep) errors.push(new GraphQLError(`Query is too deep: ${depth} levels of nested fields, and this server allows ${MAX_DEPTH}.`, s.loc));
        tooDeep = true;
        return;
      }
      if (s.name === "__typename") continue;
      const def = own(fields, s.name);
      if (!def) {
        errors.push(new GraphQLError(`Cannot query field "${s.name}" on type "${typeName}".${didYouMean(s.name, Object.keys(fields))}`, s.loc));
        continue;
      }
      const argDefs = def.args ?? {};
      for (const a of s.args) {
        const ad = own(argDefs, a.name);
        if (!ad) {
          errors.push(new GraphQLError(`Unknown argument "${a.name}" on field "${typeName}.${s.name}".${didYouMean(a.name, Object.keys(argDefs))}`, a.loc));
          continue;
        }
        if (a.value.kind === "variable") {
          const v = declared.get(a.value.name);
          if (!v) errors.push(new GraphQLError(op.name ? `Variable "$${a.value.name}" is not defined by operation "${op.name}".` : `Variable "$${a.value.name}" is not defined.`, a.value.loc));
          else if (named(t(showNode(v.type))) !== named(ad.type) || (ad.type.kind === "nonNull" && !v.type.nonNull && !v.default))
            errors.push(new GraphQLError(`Variable "$${v.name}" of type "${showNode(v.type)}" used in position expecting type "${show(ad.type)}".`, a.value.loc));
          continue;
        }
        const problem = literalProblem(a.value, ad.type);
        if (problem) errors.push(new GraphQLError(problem, a.value.loc));
      }
      for (const [name, ad] of Object.entries(argDefs))
        if (ad.type.kind === "nonNull" && ad.default === undefined && !s.args.some((a) => a.name === name))
          errors.push(new GraphQLError(`Field "${s.name}" argument "${name}" of type "${show(ad.type)}" is required, but it was not provided.`, s.loc));
      const base = named(def.type);
      if (SCALARS.has(base) && s.selections) errors.push(new GraphQLError(`Field "${s.name}" must not have a selection since type "${show(def.type)}" has no subfields.`, s.loc));
      else if (!SCALARS.has(base) && !s.selections)
        errors.push(new GraphQLError(`Field "${s.name}" of type "${show(def.type)}" must have a selection of subfields. Did you mean "${s.name} { ... }"?`, s.loc));
      else if (s.selections) walk(s.selections, base, depth + 1);
    }
  };
  if (op.type === "query") walk(op.selections, "Query");
  return errors;
}
const showNode = (n: TypeNode): string => `${n.list ? `[${showNode(n.list)}]` : n.name}${n.nonNull ? "!" : ""}`;

/* Execution. */

function literal(v: Value, vars: Record<string, unknown>): unknown {
  switch (v.kind) {
    case "int":
    case "float":
      return Number(v.value);
    case "string":
    case "enum":
      return v.value;
    case "boolean":
      return v.value === "true";
    case "null":
      return null;
    case "variable":
      return vars[v.name] ?? null;
    case "list":
      return v.items.map((i) => literal(i, vars));
    case "object":
      return Object.fromEntries(v.fields.map((f) => [f.name, literal(f.value, vars)]));
  }
}

function coerceVariables(op: Operation, given: Record<string, unknown>): { ok: true; vars: Record<string, unknown> } | { ok: false; error: GraphQLError } {
  const vars: Record<string, unknown> = {};
  for (const v of op.variables) {
    const type = showNode(v.type);
    let value = Object.hasOwn(given, v.name) ? given[v.name] : v.default ? literal(v.default, {}) : undefined;
    if (value === undefined || value === null) {
      if (v.type.nonNull) return { ok: false, error: new GraphQLError(value === null ? `Variable "$${v.name}" of non-null type "${type}" must not be null.` : `Variable "$${v.name}" of required type "${type}" was not provided.`, v.loc) };
      value = null;
    } else if (v.type.name === "Int" && !v.type.list && !Number.isInteger(value))
      return { ok: false, error: new GraphQLError(`Variable "$${v.name}" got invalid value ${JSON.stringify(value)}; Int cannot represent non-integer value: ${JSON.stringify(value)}`, v.loc) };
    else if (v.type.name === "String" && !v.type.list && typeof value !== "string")
      return { ok: false, error: new GraphQLError(`Variable "$${v.name}" got invalid value ${JSON.stringify(value)}; String cannot represent a non string value: ${JSON.stringify(value)}`, v.loc) };
    vars[v.name] = value;
  }
  return { ok: true, vars };
}

function execute(selections: Selection[], typeName: string, parent: Row, vars: Record<string, unknown>, ctx: Ctx): Row {
  const out: Row = {};
  for (const s of selections as Field[]) {
    const key = s.alias ?? s.name;
    if (s.name === "__typename") {
      out[key] = typeName;
      continue;
    }
    const def = own(SCHEMA[typeName]!, s.name)!;
    const args: Record<string, unknown> = {};
    for (const [name, ad] of Object.entries(def.args ?? {})) if (ad.default !== undefined) args[name] = ad.default;
    for (const a of s.args) args[a.name] = literal(a.value, vars);
    const value = def.resolve ? def.resolve(parent, args, ctx) : parent[def.from ?? s.name];
    out[key] = complete(value, def.type, s, vars, ctx);
  }
  return out;
}

function complete(value: unknown, type: TypeRef, field: Field, vars: Record<string, unknown>, ctx: Ctx): unknown {
  if (type.kind === "nonNull") return complete(value, type.of, field, vars, ctx);
  if (value === null || value === undefined) return null;
  if (type.kind === "list") return (value as unknown[]).map((v) => complete(v, type.of, field, vars, ctx));
  return SCALARS.has(type.name) ? value : execute(field.selections!, type.name, value as Row, vars, ctx);
}

/* HTTP. */

const MEDIA = "application/graphql-response+json";
const send = (status: number, value: unknown) => reply(status, MEDIA, JSON.stringify(value));
const requestError = (status: number, errors: GraphQLError[]) => send(status, { errors: errors.map((e) => ({ message: e.message, ...(e.loc ? { locations: [{ line: e.loc.line, column: e.loc.column }] } : {}) })) });

/** POST /graphql, as the GraphQL over HTTP spec describes it: JSON in, a GraphQL response out; 400 when the request can't run. */
export function graphqlEndpoint(db: ShopData): (req: HttpRequest) => HttpResponse {
  const answer = answerer(db);
  return (req) => {
    try {
      return answer(req);
    } catch (e) {
      // Any reply beats none: a thrown error would leave the page's request hanging.
      if (e instanceof GraphQLError) return requestError(400, [e]);
      if (e instanceof RangeError) return requestError(400, [new GraphQLError("The query is nested too deeply to read.")]);
      return requestError(500, [new GraphQLError("The GraphQL server failed on this query.")]);
    }
  };
}

function answerer(db: ShopData): (req: HttpRequest) => HttpResponse {
  return (req) => {
    const type = (header(req.headers, "Content-Type") ?? "").split(";")[0]!.trim().toLowerCase();
    if (type !== "application/json") return requestError(415, [new GraphQLError("Send the request as Content-Type: application/json, with the document in query.")]);
    const read = readJson(req.body);
    if (!read.ok) return requestError(400, [new GraphQLError(`The body isn't valid JSON: line ${read.line}, column ${read.column}: ${read.message}.`)]);
    const params = read.value as Record<string, unknown>;
    if (!params || typeof params !== "object" || Array.isArray(params) || typeof params.query !== "string") return requestError(400, [new GraphQLError("Send the GraphQL document in the request's query field.")]);
    const given = params.variables;
    if (given !== undefined && given !== null && (typeof given !== "object" || Array.isArray(given))) return requestError(400, [new GraphQLError("variables must be a JSON object.")]);
    const opName = typeof params.operationName === "string" ? params.operationName : null;
    const defs = parse(params.query);
    const ops = defs.filter((d): d is Operation => d.kind === "operation");
    const op = opName ? ops.find((o) => o.name === opName) : ops.length === 1 ? ops[0] : undefined;
    if (!op) return requestError(400, [new GraphQLError(opName ? `Unknown operation named "${opName}".` : ops.length ? "Must provide operation name if query contains multiple operations." : "The document has no operation to run.")]);
    const errors = validate(op, defs);
    if (errors.length) return requestError(400, errors);
    const vars = coerceVariables(op, (given as Record<string, unknown> | null | undefined) ?? {});
    if (!vars.ok) return requestError(400, [vars.error]);
    const ctx: Ctx = { db, queries: 0 };
    const data = execute(op.selections, "Query", {}, vars.vars, ctx);
    return send(200, { data, extensions: { sqlQueries: ctx.queries } });
  };
}
