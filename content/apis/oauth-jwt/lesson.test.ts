import { describe, expect, it } from "vitest";
import { accessToken, checkApiTask, NOW, OAUTH } from "@tintelix/api";
import { EXPIRED_TOKEN, KABIR_TOKEN, oauthJwtLesson, TAMPERED_TOKEN } from "./lesson";

const payload = (token: string) => JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString());
const step = (id: string) => oauthJwtLesson.walk.find((s) => s.id === id)!;

describe("lesson 14's recorded values match the shop", () => {
  it("quotes the tokens the sign-in server signs", () => {
    expect(KABIR_TOKEN).toBe(accessToken({ sub: "3", client_id: "shop-android", scope: "orders:read profile", jti: "kabir-1" }));
    expect(EXPIRED_TOKEN).toBe(accessToken({ sub: "3", client_id: "shop-android", scope: "orders:read profile", jti: "kabir-0", iat: NOW - 7200, exp: NOW - 3600 }));
    expect(payload(TAMPERED_TOKEN)).toEqual({ ...payload(KABIR_TOKEN), sub: "18" });
    expect(TAMPERED_TOKEN.split(".")[2]).toBe(KABIR_TOKEN.split(".")[2]);
    expect(payload(EXPIRED_TOKEN).exp).toBe(NOW - 3600);
  });

  it("sends the code challenge, state and redirect the token endpoint expects, and gets back the code it takes", () => {
    const url = new URL(step("sign-in").recorded!.request.replace(/^GET /, ""));
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: "code",
      client_id: OAUTH.clientId,
      redirect_uri: OAUTH.redirectUri,
      scope: OAUTH.scope,
      state: OAUTH.state,
      code_challenge: OAUTH.challenge,
      code_challenge_method: "S256",
    });
    const back = new URL(/Location: (\S+)/.exec(step("sign-in").recorded!.response)![1]!);
    expect([back.origin + back.pathname, back.searchParams.get("code"), back.searchParams.get("state")]).toEqual([OAUTH.redirectUri, OAUTH.code, OAUTH.state]);
  });

  it("describes the token's claims as they are", () => {
    const p = payload(KABIR_TOKEN);
    const text = step("inside-a-jwt").body + step("inside-a-jwt").summary;
    for (const claim of [`"sub": "${p.sub}"`, `"scope": "${p.scope}"`, `"exp": ${p.exp}`]) expect(step("inside-a-jwt").body).toContain(claim);
    expect(new Date(p.exp * 1000).toISOString()).toBe("2026-11-01T11:00:00.000Z");
    expect(text).toContain(`jti ${p.jti}`);
    expect(oauthJwtLesson.tasks.find((t) => t.id === "refresh")!.prompt).toContain(OAUTH.refresh);
  });

  it("passes the report job's task with HTTP Basic, and fails it with a scope the job can't have", async () => {
    const task = oauthJwtLesson.tasks.find((t) => t.id === "report-job")!;
    const basic = Buffer.from(`${OAUTH.jobId}:${OAUTH.jobSecret}`).toString("base64");
    const withBasic = `POST /oauth/token\nContent-Type: application/x-www-form-urlencoded\nAuthorization: Basic ${basic}\n\ngrant_type=client_credentials&scope=reports:read`;
    expect((await checkApiTask(task, withBasic, undefined, oauthJwtLesson.shop)).feedback).toEqual({ ok: true });
    expect((await checkApiTask(task, task.solution.replace("scope=reports:read", "scope=admin"), undefined, oauthJwtLesson.shop)).feedback.ok).toBe(false);
  });
});
