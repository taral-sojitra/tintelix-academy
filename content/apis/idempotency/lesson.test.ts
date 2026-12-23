import { checkApiTask } from "@tintelix/api";
import { describe, expect, it } from "vitest";
import { idempotencyLesson } from "./lesson";

const pay = (key?: string) => `POST /v1/payments\nContent-Type: application/json${key ? `\nIdempotency-Key: ${key}` : ""}\n\n{"order_id": 28, "amount": 2596}`;
const check = async (id: string, input: string) => (await checkApiTask(idempotencyLesson.tasks.find((t) => t.id === id)!, input, undefined, idempotencyLesson.shop)).feedback;

describe("lesson 17's tasks need the retry", () => {
  it("fails a single payment with no retry", async () => {
    expect((await check("add-the-key", pay('"x1"'))).ok).toBe(false);
    expect((await check("same-key-on-retry", pay('"pay-28-a1"'))).ok).toBe(false);
  });

  it("passes the retry with any key, quoted or bare, and with a check afterwards", async () => {
    expect(await check("add-the-key", `${pay('"x1"')}\n\n###\n${pay('"x1"')}`)).toEqual({ ok: true });
    expect(await check("add-the-key", `${pay("bare-1")}\n\n###\n${pay("bare-1")}\n\n###\nGET /v1/orders/28/payments`)).toEqual({ ok: true });
  });
});
