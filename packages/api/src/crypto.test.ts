import { describe, expect, it } from "vitest";
import { b64url, fromB64url, hmacSha256, pkceChallenge, readJwt, sha256, signJwt, utf8 } from "./crypto";

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");

describe("sha256", () => {
  it("matches the standard test vectors", () => {
    expect(hex(sha256(utf8("")))).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(hex(sha256(utf8("abc")))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(hex(sha256(utf8("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")))).toBe("248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1");
    expect(hex(sha256(utf8("a".repeat(1_000_000))))).toBe("cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0");
  });
});

describe("hmacSha256", () => {
  it("matches RFC 4231", () => {
    expect(hex(hmacSha256(utf8("Jefe"), utf8("what do ya want for nothing?")))).toBe("5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843");
    const longKey = new Uint8Array(131).fill(0xaa);
    expect(hex(hmacSha256(longKey, utf8("Test Using Larger Than Block-Size Key - Hash Key First")))).toBe("60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54");
  });
});

describe("base64url", () => {
  it("round-trips without padding, and refuses what isn't base64url", () => {
    for (const s of ["", "f", "fo", "foo", "foob", "fooba", "foobar", "ü€"]) expect(new TextDecoder().decode(fromB64url(b64url(utf8(s)))!)).toBe(s);
    expect(b64url(utf8("foob"))).toBe("Zm9vYg");
    expect(b64url(new Uint8Array([0xfb, 0xff]))).toBe("-_8");
    expect(fromB64url("Zm9vYg==")).toBeNull();
    expect(fromB64url("+/8")).toBeNull();
    expect(fromB64url("Z")).toBeNull();
    expect(fromB64url("YR"), "leftover bits must be zero").toBeNull();
    expect(fromB64url("Zm9vYh"), "leftover bits must be zero").toBeNull();
    expect(new TextDecoder().decode(fromB64url("YQ")!)).toBe("a");
  });
});

describe("pkceChallenge", () => {
  it("matches RFC 7636 appendix B", () => {
    expect(pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });
});

describe("JWTs", () => {
  const header = { alg: "HS256", typ: "at+jwt" };
  const payload = { sub: "3", scope: "orders:read" };
  const token = signJwt(header, payload, "secret");

  it("matches RFC 7515's HS256 signature", () => {
    const key = fromB64url("AyM1SysPpbyDfgZld3umj1qzKObwVMkoqQ-EstJQLr_T-1qS0gZH75aKtMN3Yj0iPS4hcgUuTwjAzZr1Z9CAow")!;
    const input = "eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ";
    expect(b64url(hmacSha256(key, utf8(input)))).toBe("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk");
  });

  it("reads back what it signed", () => {
    expect(token.split(".")).toHaveLength(3);
    expect(readJwt(token, "secret")).toEqual({ ok: true, header, payload });
  });

  it("refuses an edited payload, another key, or another algorithm", () => {
    const [h, , s] = token.split(".");
    const edited = `${h}.${b64url(utf8(JSON.stringify({ ...payload, sub: "18" })))}.${s}`;
    expect(readJwt(edited, "secret")).toEqual({ ok: false, why: "signature" });
    expect(readJwt(token, "other")).toEqual({ ok: false, why: "signature" });
    const last = token.at(-1)!;
    for (const c of "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_".replace(last, ""))
      expect(readJwt(token.slice(0, -1) + c, "secret").ok, `last character ${last} → ${c}`).toBe(false);
    expect(readJwt(signJwt({ alg: "none" }, payload, "secret"), "secret")).toEqual({ ok: false, why: "alg" });
    expect(readJwt(signJwt({ alg: "HS512" }, payload, "secret"), "secret")).toEqual({ ok: false, why: "alg" });
    const unsigned = `${b64url(utf8('{"alg":"none"}'))}.${b64url(utf8(JSON.stringify(payload)))}.`;
    expect(readJwt(unsigned, "secret")).toEqual({ ok: false, why: "alg" });
  });

  it("refuses what isn't a JWT", () => {
    for (const t of ["", "abc", token.split(".").slice(0, 2).join("."), `${token}.x`, "!!.!!.!!", `${b64url(utf8("not json"))}.${b64url(utf8("{}"))}.x`, `${b64url(utf8("[1]"))}.${b64url(utf8("{}"))}.x`])
      expect(readJwt(t, "secret"), t).toEqual({ ok: false, why: "shape" });
  });
});
