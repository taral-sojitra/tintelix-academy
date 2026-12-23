import { LIST_PARAMS, paging, PRODUCT_SORTS, type Param } from "./params";
import { RPC_PACKAGE } from "./rpc";
import { endpoints, type Endpoint } from "./reference";
import type { ShopOptions } from "./shop";
import { WEBHOOK_EVENTS } from "./webhooks";

type Schema = Record<string, unknown>;
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const content = (type: string, name: string) => ({ [type]: { schema: ref(name) } });
const listOf = (item: string): Schema => ({
  type: "object",
  required: ["data", "next"],
  properties: { data: { type: "array", items: ref(item) }, next: { type: ["string", "null"], description: "The next page's path, or null on the last page." } },
});

const product = (price: Schema): Schema => ({
  type: "object",
  required: ["id", "name", "category", "price", "stock"],
  properties: { id: { type: "integer" }, name: { type: "string" }, category: { type: "string" }, price, stock: { type: "integer", minimum: 0 } },
});
const customer: Schema = {
  id: { type: "integer" },
  name: { type: "string" },
  email: { type: "string", format: "email" },
  city: { type: ["string", "null"] },
  country: { type: "string", default: "India" },
  signed_up: { type: "string", format: "date" },
};
const { id: _id, signed_up: _signed, ...writable } = customer;

/** The shapes the shop sends and takes, named for $ref. */
function schemas(options: ShopOptions): Record<string, Schema> {
  const order: Schema = {
    type: "object",
    required: ["id", "customer_id", "ordered_at", "status", "total", "coupon"],
    properties: {
      id: { type: "integer" },
      customer_id: { type: "integer" },
      ordered_at: { type: "string", format: "date" },
      status: { type: "string", enum: ["placed", "shipped", "delivered", "cancelled"] },
      total: { type: "number", description: "In rupees." },
      coupon: { type: ["string", "null"] },
    },
  };
  return {
    Product: product({ type: "number", description: "In rupees." }),
    ProductList: listOf("Product"),
    ...(options.versioning
      ? {
          Price: { type: "object", required: ["amount", "currency"], properties: { amount: { type: "integer", description: "In paise: 100 to the rupee." }, currency: { type: "string", enum: ["INR"] } } },
          ProductV2: product(ref("Price")),
          ProductV2List: listOf("ProductV2"),
        }
      : {}),
    ProductFilter: {
      type: "object",
      additionalProperties: false,
      properties: { category: { type: "string" }, min_price: { type: "number" }, max_price: { type: "number" }, in_stock: { type: "boolean" } },
    },
    Customer: { type: "object", required: Object.keys(customer), properties: customer },
    CustomerList: listOf("Customer"),
    NewCustomer: { type: "object", required: ["name", "email"], properties: writable },
    CustomerPatch: { type: "object", description: "A JSON merge patch (RFC 7396): only the fields that change.", properties: writable },
    Order: order,
    OrderList: listOf("Order"),
    OrderItem: {
      type: "object",
      required: ["product_id", "quantity", "unit_price"],
      properties: { product_id: { type: "integer" }, quantity: { type: "integer", minimum: 1 }, unit_price: { type: "number", description: "In rupees." } },
    },
    OrderWithItems: { allOf: [ref("Order"), { type: "object", required: ["items"], properties: { items: { type: "array", items: ref("OrderItem") } } }] },
    ...(options.apiKeys
      ? {
          ApiKey: {
            type: "object",
            required: ["id", "app", "ends_with", "created", "revoked"],
            properties: { id: { type: "integer" }, app: { type: "string" }, ends_with: { type: "string" }, created: { type: "string", format: "date" }, revoked: { type: ["string", "null"], format: "date" } },
          },
          ApiKeyList: listOf("ApiKey"),
          NewApiKey: { allOf: [ref("ApiKey"), { type: "object", required: ["key"], properties: { key: { type: "string", description: "The whole key. Store it now: it isn't shown again." } } }] },
          KeyUsage: {
            type: "object",
            required: ["id", "app", "quota", "used", "resets_at"],
            properties: { id: { type: "integer" }, app: { type: "string" }, quota: { type: "integer" }, used: { type: "integer" }, resets_at: { type: "string", format: "date-time" } },
          },
        }
      : {}),
    ...(options.oauth
      ? {
          TokenRequest: {
            type: "object",
            required: ["grant_type"],
            properties: {
              grant_type: { type: "string", enum: ["authorization_code", "refresh_token", "client_credentials"] },
              code: { type: "string" },
              redirect_uri: { type: "string" },
              code_verifier: { type: "string", description: "PKCE (RFC 7636): the secret whose S256 hash went to /authorize." },
              refresh_token: { type: "string" },
              client_id: { type: "string" },
              client_secret: { type: "string" },
              scope: { type: "string" },
            },
          },
          TokenResponse: {
            type: "object",
            required: ["access_token", "token_type", "expires_in", "scope"],
            properties: { access_token: { type: "string" }, token_type: { type: "string", enum: ["Bearer"] }, expires_in: { type: "integer" }, refresh_token: { type: "string" }, scope: { type: "string" } },
          },
          OAuthError: {
            type: "object",
            required: ["error"],
            properties: { error: { type: "string", enum: ["invalid_request", "invalid_client", "invalid_grant", "unsupported_grant_type", "invalid_scope"] }, error_description: { type: "string" } },
          },
        }
      : {}),
    ...(options.idempotency
      ? {
          Payment: {
            type: "object",
            required: ["id", "order_id", "amount", "status", "created"],
            properties: { id: { type: "integer" }, order_id: { type: "integer" }, amount: { type: "number", description: "In rupees: the order's total." }, status: { type: "string", enum: ["captured"] }, created: { type: "string", format: "date-time" } },
          },
          NewPayment: { type: "object", required: ["order_id", "amount"], properties: { order_id: { type: "integer" }, amount: { type: "number" } } },
          PaymentList: listOf("Payment"),
        }
      : {}),
    ...(options.webhooks
      ? {
          WebhookRequest: {
            type: "object",
            required: ["url", "events"],
            properties: { url: { type: "string", format: "uri" }, events: { type: "array", minItems: 1, items: { type: "string", enum: [...WEBHOOK_EVENTS] } } },
          },
          Webhook: {
            type: "object",
            properties: { id: { type: "integer" }, url: { type: "string" }, events: { type: "array", items: { type: "string" } }, secret: { type: "string", description: "whsec_ and base64: the key deliveries are signed with." }, created: { type: "string", format: "date-time" } },
          },
          DeliveryList: {
            type: "object",
            properties: {
              data: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string", description: "The message id, sent as webhook-id; the same on every try." },
                    event: { type: "string" },
                    delivered: { type: "boolean" },
                    attempts: { type: "array", items: { type: "object", properties: { at: { type: "string", format: "date-time" }, status: { type: ["integer", "null"] }, ms: { type: "integer" }, error: { type: "string" } } } },
                    next_attempt: { type: ["string", "null"], format: "date-time" },
                    request: { type: "object", properties: { headers: { type: "object" }, body: { type: "string" } } },
                  },
                },
              },
              next: { type: ["string", "null"] },
            },
          },
          WebhookEvent: {
            type: "object",
            required: ["type", "timestamp", "data"],
            properties: { type: { type: "string", enum: [...WEBHOOK_EVENTS] }, timestamp: { type: "string", format: "date-time" }, data: { type: "object" } },
          },
        }
      : {}),
    ...(options.rpc
      ? {
          GetProductRequest: { type: "object", properties: { id: { type: "integer" } } },
          ListProductsRequest: { type: "object", properties: { category: { type: "string" }, pageSize: { type: "integer" } } },
          ListOrdersRequest: { type: "object", properties: { customerId: { type: "integer" } } },
          RpcProduct: { type: "object", description: "proto3 JSON: a field holding its zero value is left out.", properties: { id: { type: "integer" }, name: { type: "string" }, category: { type: "string" }, price: { type: "integer" }, stock: { type: "integer" } } },
          ListProductsResponse: { type: "object", properties: { products: { type: "array", items: ref("RpcProduct") } } },
          ListOrdersResponse: {
            type: "object",
            properties: { orders: { type: "array", items: { type: "object", properties: { id: { type: "integer" }, customerId: { type: "integer" }, orderedAt: { type: "string" }, status: { type: "string" }, total: { type: "integer" } } } } },
          },
          ConnectError: { type: "object", required: ["code"], properties: { code: { type: "string" }, message: { type: "string" }, details: { type: "array" } } },
        }
      : {}),
    ...(options.graphql
      ? {
          GraphQLRequest: {
            type: "object",
            required: ["query"],
            properties: { query: { type: "string" }, variables: { type: ["object", "null"] }, operationName: { type: ["string", "null"] } },
          },
          GraphQLResponse: {
            type: "object",
            properties: {
              data: { type: ["object", "null"] },
              errors: { type: "array", items: { type: "object", required: ["message"], properties: { message: { type: "string" }, locations: { type: "array" } } } },
              extensions: { type: "object", properties: { sqlQueries: { type: "integer", description: "Database calls the resolvers made." } } },
            },
          },
        }
      : {}),
    SalesMonth: {
      type: "object",
      required: ["month", "orders", "revenue"],
      properties: { month: { type: "string", pattern: "^\\d{4}-\\d{2}$" }, orders: { type: "integer" }, revenue: { type: "number", description: "In rupees." } },
    },
    SalesReport: listOf("SalesMonth"),
    Problem: {
      type: "object",
      description: "RFC 9457 problem details.",
      required: ["type", "title", "status", "detail"],
      properties: { type: { type: "string" }, title: { type: "string" }, status: { type: "integer" }, detail: { type: "string" } },
    },
  };
}

const queryParam = (p: Param) => ({
  name: p.name,
  in: "query",
  description: p.does,
  schema: { type: p.type, ...(p.enum ? { enum: p.enum } : {}), ...(p.minimum !== undefined ? { minimum: p.minimum } : {}), ...(p.maximum !== undefined ? { maximum: p.maximum } : {}) },
});
const ID = { name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } };
const CONNECT_ERROR = { description: "A Connect error: its code, and a message.", content: content("application/json", "ConnectError") };
const PROBLEM = { description: "A problem, as RFC 9457 problem details.", content: content("application/problem+json", "Problem") };

/** What an operation takes and sends, beyond its line. */
function shape(e: Endpoint): { body?: Record<string, unknown>; status: string; reply?: string; query?: Param[]; created?: string; gone?: string; security?: object[]; errors?: object; headers?: object[]; mediaType?: string } {
  const key = `${e.method} ${e.path}`;
  const list = LIST_PARAMS[e.path];
  if (e.method === "GET" && list) {
    const item = { "/v1/products": "Product", "/v2/products": "ProductV2", "/v1/customers": "Customer" }[e.path] ?? "Order";
    return { status: "200", reply: `${item}List`, query: list, ...(e.path === "/v1/me/orders" ? { security: [{ oauth2: ["orders:read"] }] } : {}) };
  }
  switch (key) {
    case "QUERY /v1/products":
      return { body: content("application/json", "ProductFilter"), status: "200", reply: "ProductList", query: paging(PRODUCT_SORTS) };
    case "POST /v1/customers":
    case "PUT /v1/customers/{id}":
      return { body: content("application/json", "NewCustomer"), status: e.method === "POST" ? "201" : "200", reply: "Customer" };
    case "PATCH /v1/customers/{id}":
      return { body: { ...content("application/merge-patch+json", "CustomerPatch"), ...content("application/json", "CustomerPatch") }, status: "200", reply: "Customer" };
    case "DELETE /v1/customers/{id}":
      return { status: "204" };
    case "GET /v1/reports/sales":
      return { status: "200", reply: "SalesReport" };
    case "GET /v1/openapi.json":
      return { status: "200" };
    case "GET /v1/keys/current":
      return { status: "200", reply: "KeyUsage" };
    case "GET /v1/keys":
      return { status: "200", reply: "ApiKeyList" };
    case "POST /v1/keys":
      return { status: "201", reply: "NewApiKey", created: "Created: the new key, shown whole only here, with its address in Location." };
    case "POST /oauth/token":
      return {
        body: content("application/x-www-form-urlencoded", "TokenRequest"),
        status: "200",
        reply: "TokenResponse",
        errors: { description: "An OAuth error (RFC 6749 §5.2).", content: content("application/json", "OAuthError") },
      };
    case "GET /v1/me":
      return { status: "200", reply: "Customer", security: [{ oauth2: ["profile"] }] };
    case "PATCH /v1/me":
      return { body: content("application/merge-patch+json", "CustomerPatch"), status: "200", reply: "Customer", security: [{ oauth2: ["profile:write"] }] };
    case "POST /v1/payments":
      return {
        body: content("application/json", "NewPayment"),
        status: "201",
        reply: "Payment",
        created: "Created: the payment, with its address in Location. A repeated Idempotency-Key replays it, with Idempotent-Replayed: true.",
        headers: [
          {
            name: "Idempotency-Key",
            in: "header",
            required: false,
            description: "A value new for each payment, repeated on its retries (draft-ietf-httpapi-idempotency-key-header). Kept 24 hours.",
            schema: { type: "string" },
          },
        ],
      };
    case "GET /v1/payments/{id}":
      return { status: "200", reply: "Payment" };
    case "GET /v1/orders/{id}/payments":
      return { status: "200", reply: "PaymentList" };
    case "POST /graphql":
      return {
        body: content("application/json", "GraphQLRequest"),
        status: "200",
        reply: "GraphQLResponse",
        mediaType: "application/graphql-response+json",
        errors: { description: "A request that can't run (bad JSON, a syntax or validation error): 400 with errors and no data.", content: content("application/graphql-response+json", "GraphQLResponse") },
      };
    case `POST /${RPC_PACKAGE}.ProductService/GetProduct`:
    case `POST /${RPC_PACKAGE}.ProductService/ListProducts`:
    case `POST /${RPC_PACKAGE}.OrderService/ListOrders`: {
      const method = e.path.split("/").pop()!;
      const replyName = method === "GetProduct" ? "RpcProduct" : `${method}Response`;
      return { body: content("application/json", `${method}Request`), status: "200", reply: replyName, errors: CONNECT_ERROR };
    }
    case "POST /v1/webhooks":
      return { body: content("application/json", "WebhookRequest"), status: "201", reply: "Webhook", created: "Created: the endpoint, with the secret its deliveries are signed with." };
    case "GET /v1/webhooks/{id}/deliveries":
      return { status: "200", reply: "DeliveryList" };
    case "DELETE /v1/keys/{id}":
      return { status: "204", gone: "No Content: the key is revoked." };
  }
  const one: Record<string, string> = { "/v1/products/{id}": "Product", "/v2/products/{id}": "ProductV2", "/v1/customers/{id}": "Customer", "/v1/orders/{id}": "OrderWithItems" };
  return { status: "200", reply: one[e.path]! };
}

/** OpenAPI's top-level webhooks: the requests the shop sends, which a receiver implements. */
const webhookOperations = () =>
  Object.fromEntries(
    WEBHOOK_EVENTS.map((event) => [
      event,
      {
        post: {
          summary: `The shop sends ${event}`,
          parameters: [
            { name: "webhook-id", in: "header", required: true, schema: { type: "string" }, description: "The message id: the same on every try, so a receiver can skip repeats." },
            { name: "webhook-timestamp", in: "header", required: true, schema: { type: "integer" }, description: "When this try was sent, in Unix seconds." },
            { name: "webhook-signature", in: "header", required: true, schema: { type: "string" }, description: "v1, then base64 HMAC-SHA256 of id.timestamp.body, keyed by the endpoint's secret." },
          ],
          requestBody: { required: true, content: content("application/json", "WebhookEvent") },
          responses: { "200": { description: "Any 2xx means it arrived. Anything else, or no reply within 15 seconds, and the shop tries again later." } },
        },
      },
    ]),
  );

const REPLY: Record<string, string> = { "200": "OK", "201": "Created: the new customer, with its address in Location.", "204": "No Content: it's gone." };

/**
 * The shop's OpenAPI 3.2 description, built from the same endpoint lines and query parameter table the shop checks
 * requests against, so the two can't disagree. QUERY sits under the path item's `query` field, new in 3.2.
 */
export function openApiDocument(options: ShopOptions = {}): object {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const e of endpoints(options)) {
    const s = shape(e);
    const parameters = [...(e.path.includes("{id}") ? [ID] : []), ...(s.query ?? []).map(queryParam), ...(s.headers ?? [])];
    const reply = s.reply ? { content: content(s.mediaType ?? "application/json", s.reply) } : e.path === "/v1/openapi.json" ? { content: { "application/json": { schema: { type: "object" } } } } : {};
    (paths[e.path] ??= {})[e.method.toLowerCase()] = {
      summary: e.does[0]!.toUpperCase() + e.does.slice(1),
      ...(e.note ? { description: e.note } : {}),
      ...(options.versioning && e.method === "GET" && /^\/v1\/products(\/\{id\})?$/.test(e.path) ? { deprecated: true } : {}),
      ...(parameters.length ? { parameters } : {}),
      ...(s.body ? { requestBody: { required: true, content: s.body } } : {}),
      ...(e.path === "/v1/reports/sales" ? { security: [options.apiKeys ? { apiKey: [], bearer: [] } : { bearer: [] }, ...(options.oauth ? [{ oauth2: ["reports:read"] }] : [])] } : {}),
      ...(s.security ? { security: s.security } : {}),
      responses: { [s.status]: { description: s.created ?? s.gone ?? REPLY[s.status], ...reply }, default: s.errors ?? PROBLEM },
    };
  }
  return {
    openapi: "3.2.1",
    info: { title: "Tintelix Shop API", version: "1.0.0", description: "The practice shop's API: products, customers and orders, as JSON." },
    servers: [{ url: "/sandbox/api" }],
    paths,
    ...(options.webhooks ? { webhooks: webhookOperations() } : {}),
    ...(options.apiKeys ? { security: [{ apiKey: [] }] } : {}),
    components: {
      schemas: schemas(options),
      securitySchemes: {
        bearer: { type: "http", scheme: "bearer" },
        ...(options.apiKeys ? { apiKey: { type: "apiKey", in: "header", name: "X-API-Key" } } : {}),
        ...(options.oauth
          ? {
              oauth2: {
                type: "oauth2",
                flows: {
                  authorizationCode: {
                    authorizationUrl: "https://auth.tintelix.app/authorize",
                    tokenUrl: "/oauth/token",
                    refreshUrl: "/oauth/token",
                    scopes: { "orders:read": "Read your orders", profile: "Read your profile", "profile:write": "Change your profile" },
                  },
                  clientCredentials: { tokenUrl: "/oauth/token", scopes: { "reports:read": "Read the monthly sales report" } },
                },
              },
            }
          : {}),
      },
    },
  };
}
