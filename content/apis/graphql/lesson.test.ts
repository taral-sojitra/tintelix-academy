import { checkApiTask } from "@tintelix/api";
import { describe, expect, it } from "vitest";
import { graphqlLesson } from "./lesson";

const gql = (body: string) => `POST /graphql\nContent-Type: application/json\n\n${body}`;
const check = async (id: string, input: string) => (await checkApiTask(graphqlLesson.tasks.find((t) => t.id === id)!, input, undefined, graphqlLesson.shop)).feedback;

describe("lesson 18's tasks", () => {
  it("take the fields in any order", async () => {
    expect(await check("just-two-fields", gql('{"query": "{ product(id: 9) { stock name } }"}'))).toEqual({ ok: true });
    expect(await check("orders-in-one", gql('{"query": "query { customer(id: 2) { orders { status id } name } }"}'))).toEqual({ ok: true });
  });

  it("need every field asked for, and no more", async () => {
    expect((await check("just-two-fields", gql('{"query": "{ product(id: 9) { name } }"}'))).ok).toBe(false);
    expect((await check("orders-in-one", gql('{"query": "{ customer(id: 2) { name orders(first: 2) { id status } } }"}'))).ok).toBe(false);
  });

  it("say which endpoint a REST request missed", async () => {
    const f = await check("orders-in-one", "GET /v1/orders?customer_id=2");
    expect(f).toMatchObject({ ok: false, kind: "path" });
    expect(f.ok ? "" : f.message).toContain("answers a GraphQL query");
  });

  it("quote the GraphQL error when a request is refused", async () => {
    const f = await check("use-a-variable", graphqlLesson.tasks.find((t) => t.id === "use-a-variable")!.starter);
    expect(f.ok ? "" : f.message).toContain('It said: Variable "$id" of required type "Int!" was not provided.');
  });

  it("pass a variable given as a number, not as text", async () => {
    const q = "query Product($id: Int!) { product(id: $id) { name price } }";
    expect(await check("use-a-variable", gql(JSON.stringify({ query: q, variables: { id: 7 } })))).toEqual({ ok: true });
    expect((await check("use-a-variable", gql(JSON.stringify({ query: q, variables: { id: "7" } })))).ok).toBe(false);
  });
});
