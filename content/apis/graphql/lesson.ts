import type { ApiLesson } from "@tintelix/schema";

/** A GraphQL request as the GraphQL over HTTP spec sends it: POST /graphql with the document, and any variables, as JSON. */
const gql = (query: string, variables?: Record<string, unknown>) =>
  `POST /graphql\nContent-Type: application/json\n\n{"query": ${JSON.stringify(query)}${variables ? `, "variables": ${JSON.stringify(variables).replace(/":/g, '": ')}` : ""}}`;
const join = (...parts: string[]) => parts.join("\n\n###\n");
const NESTED = "{ customer(id: 3) { name orders(first: 1) { id total items { quantity product { name } } } } }";
const BY_ID = "query Product($id: Int!) { product(id: $id) { name price } }";

/** Lesson 18: one endpoint where the client names the fields it wants; naive resolvers make N+1 queries (HLD's APIs plan). */
export const graphqlLesson: ApiLesson = {
  id: "api-graphql",
  home: "apis",
  slug: "graphql",
  topic: "GraphQL",
  title: "Ask for exactly the fields you need",
  promise: "Ask one endpoint for exactly the fields a screen needs, nested data included, and see what naive resolvers cost the database.",
  minutes: 12,
  level: 2,
  buildsOn: ["api-rest"],
  shop: { graphql: true },
  walk: [
    {
      id: "one-endpoint",
      tag: "concept",
      title: "One endpoint, and the client chooses",
      body: "In REST each resource has its own URL, and the server decides which fields each reply carries. GraphQL has one endpoint, `POST /graphql`. The client sends a **query** naming the fields it wants, and the reply has exactly those, in the same shape.",
      summary: "The endpoint list: the REST endpoints, and POST /graphql, which answers a GraphQL query.",
    },
    {
      id: "ask-for-fields",
      tag: "request",
      title: "Two fields, two fields back",
      body: "`GET /v1/products/3` sends every field of the product. This query asks for `name` and `price`, so the reply has those two under `data`, and nothing else. Its type is `application/graphql-response+json`, from the GraphQL over HTTP spec, and `extensions` is where this sandbox counts database queries.",
      request: gql("{ product(id: 3) { name price } }"),
      hl: [4],
      expect: {
        status: 200,
        headers: { "Content-Type": "application/graphql-response+json" },
        json: [
          { pointer: "/data/product", equals: { name: "Power Bank", price: 1299 } },
          { pointer: "/extensions/sqlQueries", equals: 1 },
        ],
      },
      app: null,
      summary: 'A query for product 3\'s name and price gets 200: {"data": {"product": {"name": "Power Bank", "price": 1299}}}, and sqlQueries 1.',
    },
    {
      id: "nested",
      tag: "request",
      title: "A customer, an order, its products",
      body: "Fields can hold objects, so one query can follow them: Kabir, his first order, its items and each item's product name. One request, and the reply is shaped like the query.",
      request: gql(NESTED),
      hl: [4],
      expect: {
        status: 200,
        json: [
          { pointer: "/data/customer/name", equals: "Kabir Mehta" },
          { pointer: "/data/customer/orders/0/total", equals: 7697 },
          { pointer: "/data/customer/orders/0/items/2/product/name", equals: "Skipping Rope" },
        ],
      },
      app: null,
      summary:
        "One query for customer 3 gets Kabir Mehta, his order 2 (total 7697) and its three items: Smart Watch, Yoga Mat and Skipping Rope, each with quantity 1.",
    },
    {
      id: "three-rest-calls",
      tag: "pattern",
      title: "The same screen from REST",
      body: "From REST the same screen takes three round trips: the customer, his orders, then the order with its items. Each reply carries every field the server chose, and the items name products only by `product_id`, so the names would cost three more calls.",
      request: join("GET /v1/customers/3", "GET /v1/orders?customer_id=3&limit=1", "GET /v1/orders/2"),
      expect: { status: 200, json: [{ pointer: "/items/0/product_id", equals: 2 }, { pointer: "/items/0/product", exists: false }] },
      app: null,
      summary: "Three REST requests: customer 3, his first order, and order 2, whose items list product_id 2, 13 and 15 with no names.",
    },
    {
      id: "typo",
      tag: "watch-out",
      title: "The query is checked before it runs",
      body: "The server checks every query against its **schema** first. A field that doesn't exist stops the whole request: **400**, an `errors` list saying where, and no `data` at all. Here `nmae` is a typo, and the server suggests the field it probably meant.",
      request: gql("{ product(id: 3) { nmae price } }"),
      expect: {
        status: 400,
        json: [
          { pointer: "/errors/0/message", equals: 'Cannot query field "nmae" on type "Product". Did you mean "name"?' },
          { pointer: "/errors/0/locations/0", equals: { line: 1, column: 20 } },
          { pointer: "/data", exists: false },
        ],
      },
      app: null,
      summary: 'A query asking for nmae gets 400 with one error: Cannot query field "nmae" on type "Product". Did you mean "name"? at line 1, column 20, and no data.',
    },
    {
      id: "n-plus-one",
      tag: "predict",
      title: "Twenty customers and their orders",
      body: "Each field is filled in by a **resolver**, a function on the server. This sandbox's resolvers are written the simple way: each one runs a database query for its own object.",
      request: gql("{ customers { name orders { total } } }"),
      expect: { status: 200, json: [{ pointer: "/extensions/sqlQueries", equals: 21 }] },
      app: null,
      predict: {
        ask: "How many database queries does this one request make?",
        options: ["1", "2", "21"],
        answer: 2,
        of: "free",
        why: "21: one for the 20 customers, then one for each customer's orders. That's the N+1 problem: one query for the list, plus one per item in it. The client sent one small request; the database did 21 round trips.",
      },
      summary: "A query for every customer's name and order totals gets 200 with 20 customers, and extensions.sqlQueries is 21.",
    },
    {
      id: "variables",
      tag: "request",
      title: "Values go in variables",
      body: "Apps don't paste ids into the query text. They declare a variable, `$id: Int!`, and send its value beside the query in `variables`. The query stays the same for every product, and the server checks each value's type.",
      request: gql(BY_ID, { id: 5 }),
      hl: [4],
      expect: { status: 200, json: [{ pointer: "/data/product", equals: { name: "USB-C Cable", price: 499 } }] },
      app: null,
      summary: 'The query Product($id: Int!) with variables {"id": 5} gets 200: USB-C Cable, price 499.',
    },
    {
      id: "dataloader",
      tag: "concept",
      title: "Batching fixes N+1",
      body: "The fix is to batch: collect the 20 customer ids, then fetch all their orders in one query, `WHERE customer_id IN (…)`. Libraries like **DataLoader** do this at each level of a query, so the request above would cost 2 queries, not 21. This sandbox keeps its resolvers naive so the count shows.",
      summary: "The endpoint list. With batched resolvers, the 20 customers and their orders take 2 queries instead of 21.",
    },
    {
      id: "what-it-costs",
      tag: "watch-out",
      title: "What one endpoint gives up",
      body: "Most GraphQL requests are a POST to one URL, so HTTP caches, logs and per-endpoint limits can't see what was asked. And one query can ask for a great deal: customers, their orders, each order's customer, their orders again. So servers cap how deep or costly a query may be; this one is six levels deep, and this server allows five.",
      request: gql("{ customers { orders { customer { orders { customer { orders { id } } } } } } }"),
      expect: {
        status: 400,
        json: [
          { pointer: "/errors/0/message", equals: "Query is too deep: 6 levels of nested fields, and this server allows 5." },
          { pointer: "/data", exists: false },
        ],
      },
      app: null,
      summary: "A query six levels deep, customers to orders to customer and back three times, gets 400: Query is too deep: 6 levels of nested fields, and this server allows 5. No data.",
    },
  ],
  syntax: {
    code: `POST /graphql\nContent-Type: application/json\n\n{"query": "query Order($id: Int!) { order(id: $id) { status customer { name } } }", "variables": {"id": 7}}`,
    notes: [
      "One endpoint: the query names the fields, and the reply has that shape under data.",
      "A query the schema rejects: 400, errors with locations, no data.",
      "Each nested object can be a database query: batch them, or N+1 follows.",
    ],
  },
  mistake: "Writing each resolver to fetch its own row. A list of 20 customers with their orders then makes 21 database queries; batch the lookups, with something like DataLoader, and it makes 2.",
  tasks: [
    {
      id: "just-two-fields",
      prompt: "The stock badge on product **9**'s page needs only its **name** and **stock**, but this query asks for everything. Ask for just those two fields.",
      starter: gql("{ product(id: 9) { id name category price stock } }"),
      hint: "Keep product(id: 9) and list only the fields the badge shows.",
      solution: gql("{ product(id: 9) { name stock } }"),
    },
    {
      id: "orders-in-one",
      prompt: "Diya's order history makes two REST calls: her customer record, then her orders. Get her **name** and each order's **id** and **status** in one GraphQL request. Diya is customer 2.",
      starter: join("GET /v1/customers/2", "GET /v1/orders?customer_id=2"),
      hint: "Start from customer(id: 2), and nest orders inside it with the two fields.",
      solution: gql("{ customer(id: 2) { name orders { id status } } }"),
    },
    {
      id: "use-a-variable",
      prompt: "This query declares `$id`, but the request never gives it a value, so the server answers **400**. Send it for product **7**.",
      starter: gql(BY_ID),
      hint: 'Add "variables": {"id": 7} beside "query" in the JSON body.',
      solution: gql(BY_ID, { id: 7 }),
    },
  ],
  cheatsheet: [
    { heading: "The request", text: ['`POST /graphql` with JSON: `{"query": "…", "variables": {…}, "operationName": "…"}`.'] },
    { heading: "The reply", text: ["`data` shaped like the query. A query the schema rejects: 400 with `errors` and no `data`."] },
    { heading: "N+1", text: ["One query for a list, plus one per item: batch the lookups (DataLoader) to make it two."] },
    { heading: "Limits", text: ["Servers cap a query's depth or cost; this sandbox allows 5 levels below the top and 1000 database queries."] },
  ],
};
