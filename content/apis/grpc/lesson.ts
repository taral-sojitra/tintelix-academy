import type { ApiLesson } from "@tintelix/schema";

/** A Connect unary call: POST to the procedure's path with the request message as JSON, and the protocol version clients should send. */
const call = (method: string, body: string) => `POST /tintelix.shop.v1.${method}\nContent-Type: application/json\nConnect-Protocol-Version: 1\n\n${body}`;
/** The same call without the optional header, for task solutions, so the checker never blames its absence. */
const bare = (method: string, body: string) => `POST /tintelix.shop.v1.${method}\nContent-Type: application/json\n\n${body}`;

/** GetProduct for product 3 over gRPC, as recorded: protobuf bytes in gRPC's frames (checked against protobuf.ts in the lesson's test). */
export const GRPC_REQUEST = "POST /tintelix.shop.v1.ProductService/GetProduct HTTP/2\ncontent-type: application/grpc\nte: trailers\n\n00 00 00 00 02 08 03";
export const GRPC_RESPONSE =
  "HTTP/2 200\ncontent-type: application/grpc\n\n00 00 00 00 21 08 03 12 0a 50 6f 77 65 72 20 42\n61 6e 6b 1a 0b 45 6c 65 63 74 72 6f 6e 69 63 73\n20 93 0a 28 c8 01\n\ngrpc-status: 0";
/** A server stream, as Connect sends it: each message after a flag byte and four bytes of length; flag 02 ends it. */
export const STREAM_REQUEST = 'POST /tintelix.shop.v1.OrderService/WatchOrder HTTP/1.1\nContent-Type: application/connect+json\nConnect-Protocol-Version: 1\n\n[00 00 00 00 0e] {"orderId":31}';
export const STREAM_RESPONSE = 'HTTP/1.1 200 OK\nContent-Type: application/connect+json\n\n[00 00 00 00 13] {"status":"packed"}\n[00 00 00 00 14] {"status":"shipped"}\n[02 00 00 00 02] {}';

/** Lesson 19: a .proto contract, protobuf on the wire, and the same procedures called as JSON over Connect (HLD's APIs plan). */
export const grpcLesson: ApiLesson = {
  id: "api-grpc",
  home: "apis",
  slug: "grpc",
  topic: "gRPC",
  title: "A contract that writes the code",
  promise: "Read a .proto contract, see the bytes gRPC sends, and call the same procedures as JSON over Connect.",
  minutes: 12,
  level: 2,
  buildsOn: ["api-rest"],
  shop: { rpc: true },
  walk: [
    {
      id: "contract",
      tag: "concept",
      title: "Start from the contract",
      body: "A gRPC API starts from a `.proto` file: each service, its methods, like `rpc GetProduct(GetProductRequest) returns (Product);`, and each message's fields, each with a number: `int32 price = 4;`. Tools generate the client and the server code from it, in Go, Java, TypeScript and more. Open **The shop's .proto** under the endpoint list to read this shop's.",
      summary:
        "The endpoint list: three procedures under tintelix.shop.v1, ProductService/GetProduct, ProductService/ListProducts and OrderService/ListOrders, with the shop's .proto below it: two services and the messages Product, GetProductRequest, ListProductsRequest, ListProductsResponse, Order, ListOrdersRequest and ListOrdersResponse.",
    },
    {
      id: "grpc-on-the-wire",
      tag: "pattern",
      title: "What gRPC sends",
      body: "gRPC is a POST over HTTP/2 to `/package.Service/Method`, with `content-type: application/grpc`. The body is the message in Protocol Buffers' binary form, after five bytes of framing. The outcome comes last, in a trailer: `grpc-status: 0` means OK.",
      recorded: { request: GRPC_REQUEST, response: GRPC_RESPONSE, note: "the sandbox speaks Connect over HTTP/1.1, not raw gRPC over HTTP/2, so this call was saved." },
      summary:
        "A recorded gRPC call: POST /tintelix.shop.v1.ProductService/GetProduct over HTTP/2 with the 7 bytes 00 00 00 00 02 08 03. The reply: 200, application/grpc, 38 bytes holding Power Bank, Electronics, 1299 and 200, then the trailer grpc-status: 0.",
    },
    {
      id: "bytes",
      tag: "concept",
      title: "Field numbers, not field names",
      body: "`08` is field 1 as a varint, then its value, `03`. `12 0a` is field 2 as a string of 10 bytes, then \"Power Bank\". Names never travel, so messages are small and fast to parse, but unreadable without the `.proto`. The first five bytes are gRPC's frame: a flag, then the message's length, `00 00 00 21`, 33 bytes.",
      summary: "The same bytes, explained: 08 03 is id 3; 12 0a and 10 bytes is the name; 1a 0b and 11 bytes the category; 20 93 0a is price 1299; 28 c8 01 is stock 200.",
    },
    {
      id: "connect-call",
      tag: "request",
      title: "The same procedure, as JSON",
      body: "Browsers can't send raw gRPC, so this shop speaks **Connect**, a protocol that serves the same `.proto` services over plain HTTP. The path is the same; the body is the request message as JSON, and so is the reply.",
      request: call("ProductService/GetProduct", '{"id": 3}'),
      hl: [1, 5],
      expect: {
        status: 200,
        headers: { "Content-Type": "application/json" },
        json: [{ pointer: "", equals: { id: 3, name: "Power Bank", category: "Electronics", price: 1299, stock: 200 } }],
      },
      app: null,
      summary: 'GetProduct with {"id": 3} gets 200 and the product as JSON: id 3, Power Bank, Electronics, price 1299, stock 200.',
    },
    {
      id: "zero-values",
      tag: "predict",
      title: "An empty shelf",
      body: "The Spice Box, product 9, is out of stock: its stock is 0.",
      request: call("ProductService/GetProduct", '{"id": 9}'),
      expect: { status: 200, json: [{ pointer: "/name", equals: "Spice Box" }, { pointer: "/stock", exists: false }] },
      app: null,
      predict: {
        ask: "What does the reply say about stock?",
        options: ['"stock": 0', '"stock": null', "Nothing: stock isn't in it"],
        answer: 2,
        of: "free",
        why: "Nothing. proto3 doesn't send a field that holds its zero value, in bytes or in JSON. Generated client code fills the 0 back in; reading raw JSON, a missing number means 0.",
      },
      summary: "GetProduct for product 9 gets 200: id 9, Spice Box, Home, price 899, and no stock field at all.",
    },
    {
      id: "wrong-field",
      tag: "watch-out",
      title: "A misspelt field is ignored",
      body: "The request message has the fields its `.proto` declares: `customer_id`, which JSON may also write `customerId`. Connect servers ignore any other name, so `customer` never arrives and `customer_id` reads as unset. This server refuses that with the code `invalid_argument`, sent as **400**; a server that doesn't check would quietly use 0.",
      request: call("OrderService/ListOrders", '{"customer": 3}'),
      expect: {
        status: 400,
        json: [
          { pointer: "/code", equals: "invalid_argument" },
          { pointer: "/message", equals: "customer_id must be set." },
        ],
      },
      app: null,
      summary: 'ListOrders with {"customer": 3} gets 400: code invalid_argument, message customer_id must be set.',
    },
    {
      id: "stream",
      tag: "pattern",
      title: "One request, a stream of replies",
      body: "A method declared `returns (stream OrderUpdate)` sends many messages on one response, each framed with a flag byte and its length; a frame flagged `02` ends the stream. Connect writes the messages as JSON here; gRPC sends the same frames as protobuf, and streams can also run from client to server, or both ways at once.",
      recorded: { request: STREAM_REQUEST, response: STREAM_RESPONSE, note: "the shop's service has no streaming methods, so this stream was saved." },
      summary: 'A recorded server stream: WatchOrder for order 31 gets one 200 response with two messages, {"status":"packed"} and {"status":"shipped"}, then an end-of-stream frame.',
    },
    {
      id: "when-grpc",
      tag: "concept",
      title: "Where gRPC fits",
      body: "gRPC suits calls between your own services: one contract, generated code in each language, small messages and streams over HTTP/2. Browsers can't read HTTP/2 trailers, so web apps go through Connect or gRPC-Web, and public APIs still mostly use REST and JSON.",
      summary: "The endpoint list again. gRPC between services; Connect or gRPC-Web for browsers; REST for public APIs.",
    },
  ],
  syntax: {
    code: call("ProductService/GetProduct", '{"id": 3}'),
    notes: [
      "The path is /package.Service/Method; the body is the request message.",
      "JSON names: the .proto's, or lowerCamelCase. Fields holding zero are left out.",
      "Errors: a code and a message, like not_found (404) or invalid_argument (400).",
    ],
  },
  mistake: "Reading a missing field as missing data. proto3 leaves out any field holding its zero value, so a stock of 0 doesn't travel at all; generated clients fill the zero back in.",
  tasks: [
    {
      id: "get-product",
      prompt: "The app reads product **12** from the REST API. Get it from the shop's Connect service instead, with **GetProduct**.",
      starter: "GET /v1/products/12",
      hint: 'POST to /tintelix.shop.v1.ProductService/GetProduct with Content-Type: application/json and the body {"id": 12}.',
      solution: bare("ProductService/GetProduct", '{"id": 12}'),
    },
    {
      id: "list-orders",
      prompt: "This **ListOrders** call is refused with invalid_argument: the server never saw a customer. Fix it so it lists customer **4**'s orders.",
      starter: call("OrderService/ListOrders", '{"customer": 4}'),
      hint: "The .proto calls the field customer_id; in JSON you can also write customerId.",
      solution: bare("OrderService/ListOrders", '{"customerId": 4}'),
    },
    {
      id: "list-books",
      prompt: "The Books shelf shows two products at a time. Ask **ListProducts** for just the first **2** in **Books**.",
      starter: call("ProductService/ListProducts", '{"category": "Books"}'),
      hint: "ListProductsRequest has a second field, page_size, written pageSize in JSON.",
      solution: bare("ProductService/ListProducts", '{"category": "Books", "pageSize": 2}'),
    },
  ],
  cheatsheet: [
    { heading: "The contract", text: ["`service ProductService { rpc GetProduct(GetProductRequest) returns (Product); }` and `message Product { int32 id = 1; string name = 2; }`."] },
    { heading: "On the wire", text: ["gRPC: POST over HTTP/2, `application/grpc`, a 5-byte frame then protobuf; the outcome in the `grpc-status` trailer."] },
    { heading: "Connect", text: ['`POST /pkg.Service/Method` with JSON; errors are `{"code", "message"}` with an HTTP status.'] },
  ],
};
