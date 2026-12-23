import type { Subject } from "@tintelix/schema";

/** An API lesson's stub; builds-on names other API lessons by slug, or a System Design lesson by its id after "sd:". */
const l = (slug: string, topic: string, title: string, summary: string, buildsOn: string[] = []) => ({
  id: `api-${slug}`,
  slug,
  topic,
  title,
  summary,
  buildsOn: buildsOn.map((b) => (b.startsWith("sd:") ? b.slice(3) : `api-${b}`)),
});

/** The 20 APIs lessons in five modules (HLD's "APIs: 20 lessons in 5 modules"); the unbuilt ones show as coming soon. */
export const apis: Subject = {
  id: "apis",
  title: "APIs",
  blurb: "Design, call and break real HTTP APIs against a mock server in your browser.",
  phase: 2,
  modules: [
    {
      title: "HTTP basics",
      lessons: [
        l("what-is-an-api", "What is an API", "Ask the shop, not its database", "The shop's app asks the shop's API for products through a fixed list of requests, without seeing how the server works inside."),
        l("request-and-response", "Request and response", "One request, one reply", "One exchange end to end: the request carries a method, a URL, headers and a body; the reply brings back a status, headers and a body.", ["what-is-an-api"]),
        l("http-methods", "HTTP methods", "Read, create, replace, change, remove", "GET reads, POST creates, PUT replaces, PATCH changes part, DELETE removes; QUERY sends a search in its body and is safe to retry.", ["request-and-response"]),
        l("status-codes", "Status codes", "What the three digits tell you", "2xx went well, 3xx look elsewhere, 4xx the request was wrong, 5xx the server failed; 401, 403 and 404 mean different things.", ["request-and-response"]),
        l("headers", "Headers", "The notes that ride with every message", "Content-Type, Authorization and Cache-Control travel with each message; with an ETag, a repeat request gets 304 Not Modified and no body.", ["request-and-response"]),
        l("json", "JSON", "Objects that travel as text", "An object becomes text, travels and is parsed back, nested objects and arrays included; one missing quote and the server answers 400.", ["request-and-response"]),
      ],
    },
    {
      title: "Designing REST APIs",
      lessons: [
        l("rest", "REST", "Nouns, a few verbs, no memory", "Resources are nouns with URLs, the same few methods act on all of them, and the server keeps no session between requests.", ["http-methods", "status-codes"]),
        l("endpoints", "Endpoints and resources", "A collection, an item, a nested list", "/customers, /customers/3 and /customers/3/orders: a collection, one item and a nested collection.", ["rest"]),
        l("parameters", "Query and path parameters", "Which one, and filtered how?", "The path picks which resource (/orders/42); the query string filters, sorts and pages a collection (?status=shipped).", ["endpoints"]),
        l("pagination", "Pagination", "The next 20, without skipping any", "Offset pages skip or repeat items when new ones arrive while someone scrolls; a cursor keeps its place.", ["parameters"]),
        l("versioning", "Versioning", "Change the API without breaking apps", "/v1 and /v2 run side by side; breaking changes go to v2; v1 announces its end date with a Sunset header, then retires.", ["endpoints"]),
        l("openapi", "OpenAPI docs", "One file that describes every endpoint", "One OpenAPI file describes every endpoint and generates the docs page, client code and request checks.", ["json", "endpoints"]),
      ],
    },
    {
      title: "Security",
      lessons: [
        l("api-keys", "API keys", "Which app is calling?", "A key in a header names the calling app; every call is checked and counted against a quota; a leaked key gets rotated.", ["headers"]),
        l("oauth-jwt", "OAuth 2.0 and JWT", "Let the app act for the user", "The user signs in at the authorisation server, the app gets an access token, and the API checks the JWT's signature and expiry without a database lookup.", ["api-keys"]),
        l("cors", "CORS", "Why the browser hid the reply", "The browser asks first with an OPTIONS preflight; Access-Control-Allow-Origin decides whether the page may read the reply; curl and servers aren't affected.", ["headers"]),
      ],
    },
    {
      title: "Reliability",
      lessons: [
        l("rate-limiting", "Rate limiting", "Slow down: 429 and Retry-After", "Over the limit, the API answers 429 Too Many Requests with Retry-After, and a well-behaved client waits before trying again.", ["status-codes", "api-keys", "sd:rate-limiting"]),
        l("idempotency", "Idempotency", "Retry the payment, charge once", "A payment retried after a timeout carries the same Idempotency-Key, so the server returns the first result instead of charging twice.", ["http-methods", "sd:idempotency"]),
      ],
    },
    {
      title: "Beyond REST",
      lessons: [
        l("graphql", "GraphQL", "Ask for exactly the fields you need", "One endpoint where the client asks for exactly the fields it needs, replacing three REST calls with one; naive resolvers cause N+1 database queries.", ["rest"]),
        l("grpc", "gRPC", "A contract that writes the code", "A .proto contract generates client and server code; compact Protocol Buffers messages travel over HTTP/2, streams included.", ["rest"]),
        l("webhooks", "Webhooks", "Don't call us, we'll call you", "Instead of polling every minute, the provider POSTs to your URL when something happens; you check its signature, reply 2xx quickly, and missed deliveries are retried.", ["http-methods", "headers"]),
      ],
    },
  ],
};
