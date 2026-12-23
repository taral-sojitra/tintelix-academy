import { describe, expect, it } from "vitest";
import type { ApiStep } from "@tintelix/schema";
import { parseResponse } from "./response";
import { runApiStep } from "./walk";

describe("parseResponse", () => {
  it("reads a recorded reply", () => {
    expect(parseResponse("HTTP/1.1 302 Found\nLocation: https://shop.tintelix.app/callback?code=x\nCache-Control: no-store\n")).toEqual({
      ok: true,
      response: { status: 302, statusText: "Found", headers: [["Location", "https://shop.tintelix.app/callback?code=x"], ["Cache-Control", "no-store"]], body: "" },
    });
    expect(parseResponse('HTTP/2 200\nContent-Type: application/json\n\n{"ok": true}')).toEqual({ ok: true, response: { status: 200, statusText: "OK", headers: [["Content-Type", "application/json"]], body: '{"ok": true}' } });
  });

  it("says what's wrong with one that isn't", () => {
    expect(parseResponse("302 Found")).toEqual({ ok: false, message: "A reply starts with its status line, like HTTP/1.1 302 Found." });
    expect(parseResponse("HTTP/1.1 302 Found\nLocation https://x")).toEqual({ ok: false, message: "Line 2 isn't a header: write Name: value." });
  });
});

describe("a recorded step", () => {
  it("shows its exchange without sending anything", async () => {
    const step: ApiStep = { id: "sign-in", tag: "request", title: "Sign in", body: "b", summary: "s", recorded: { request: "GET https://auth.tintelix.app/authorize?client_id=shop-android", response: "HTTP/1.1 302 Found\nLocation: https://shop.tintelix.app/callback?code=QzX4mT8vK2pL\n" } };
    expect(await runApiStep(step)).toEqual({
      kind: "recorded",
      request: "GET https://auth.tintelix.app/authorize?client_id=shop-android",
      response: { status: 302, statusText: "Found", headers: [["Location", "https://shop.tintelix.app/callback?code=QzX4mT8vK2pL"]], body: "" },
    });
  });
});
