import { checkApiTask, encodeMessage, grpcFrame, hex, parseResponse, SHOP_PROTO } from "@tintelix/api";
import { describe, expect, it } from "vitest";
import { GRPC_REQUEST, GRPC_RESPONSE, grpcLesson, STREAM_REQUEST, STREAM_RESPONSE } from "./lesson";

const check = async (id: string, input: string) => (await checkApiTask(grpcLesson.tasks.find((t) => t.id === id)!, input, undefined, grpcLesson.shop)).feedback;
const bodyOf = (text: string) => text.slice(text.indexOf("\n\n") + 2);

describe("lesson 19's recordings", () => {
  it("show the bytes protobuf.ts makes for GetProduct 3 and Power Bank", () => {
    expect(bodyOf(GRPC_REQUEST)).toBe(hex(grpcFrame(encodeMessage([{ num: 1, type: "varint", value: 3 }]))));
    const product = encodeMessage([
      { num: 1, type: "varint", value: 3 },
      { num: 2, type: "string", value: "Power Bank" },
      { num: 3, type: "string", value: "Electronics" },
      { num: 4, type: "varint", value: 1299 },
      { num: 5, type: "varint", value: 200 },
    ]);
    const reply = parseResponse(GRPC_RESPONSE);
    // Written 16 bytes to a line, as a hex dump.
    expect(reply.ok && reply.response.body.split("\n\n")[0]!.split("\n").join(" ")).toBe(hex(grpcFrame(product)));
    expect(reply.ok && reply.response.body.split("\n\n")[0]!.split("\n").every((line) => line.split(" ").length <= 16)).toBe(true);
    expect(product.length).toBe(0x21);
  });

  it("frame each streamed message with its real length", () => {
    for (const text of [bodyOf(STREAM_REQUEST), bodyOf(STREAM_RESPONSE)])
      for (const line of text.split("\n")) {
        const m = /^\[([0-9a-f ]+)\] (.*)$/.exec(line)!;
        const bytes = m[1]!.split(" ").map((b) => parseInt(b, 16));
        expect(bytes.slice(1).reduce((n, b) => n * 256 + b, 0), line).toBe(new TextEncoder().encode(m[2]!).length);
      }
  });

  it("match the shop's .proto field numbers", () => {
    for (const field of ["int32 id = 1;", "string name = 2;", "string category = 3;", "int32 price = 4;", "int32 stock = 5;", "int32 customer_id = 1;", "int32 page_size = 2;"]) expect(SHOP_PROTO).toContain(field);
  });
});

describe("lesson 19's tasks", () => {
  it("take the .proto's field names as well as lowerCamelCase", async () => {
    const call = (body: string) => `POST /tintelix.shop.v1.OrderService/ListOrders\nContent-Type: application/json\n\n${body}`;
    expect(await check("list-orders", call('{"customer_id": 4}'))).toEqual({ ok: true });
  });

  it("quote the Connect error, and don't blame the optional protocol header", async () => {
    const f = await check("get-product", 'POST /tintelix.shop.v1.ProductService/GetProduct\nContent-Type: application/json\n\n{"id": 99}');
    expect(f.ok ? "" : f.message).toContain("It said: No product has id 99.");
    expect(f.ok ? "" : f.message).not.toContain("Connect-Protocol-Version");
  });

  it("name the procedure a call went to when it's the wrong one", async () => {
    const f = await check("list-books", 'POST /tintelix.shop.v1.ProductService/GetProduct\nContent-Type: application/json\n\n{"id": 10}');
    expect(f).toMatchObject({ ok: false, kind: "path" });
    expect(f.ok ? "" : f.message).toContain("calls ListProducts");
  });
});
