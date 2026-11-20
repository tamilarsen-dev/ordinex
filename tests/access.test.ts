import { env } from "cloudflare:workers";
import { Hono } from "hono";
import { generateKeyPair, SignJWT, type CryptoKey } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { accessMiddleware } from "../src/worker/access";
import type { AppEnv, Bindings } from "../src/worker/env";
import worker from "../src/worker/index";

const TEAM = "test.cloudflareaccess.com";
const AUD = "test-aud";
const enforced: Bindings = {
  ...env,
  VAPID_PUBLIC_KEY: "",
  VAPID_PRIVATE_KEY: "",
  VAPID_SUBJECT: "",
  ACCESS_DEV_BYPASS: undefined,
  ACCESS_TEAM_DOMAIN: TEAM,
  ACCESS_AUD: AUD,
};

let good: { privateKey: CryptoKey; publicKey: CryptoKey };
let other: { privateKey: CryptoKey; publicKey: CryptoKey };

beforeAll(async () => {
  good = await generateKeyPair("RS256");
  other = await generateKeyPair("RS256");
});

function sign(key: CryptoKey, claims: { aud?: string; iss?: string; exp?: string | number } = {}) {
  return new SignJWT({ email: "owner@example.com" })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt()
    .setIssuer(claims.iss ?? `https://${TEAM}`)
    .setAudience(claims.aud ?? AUD)
    .setExpirationTime(claims.exp ?? "1h")
    .sign(key);
}

function testApp() {
  const a = new Hono<AppEnv>();
  a.use("*", accessMiddleware({ getKey: async () => good.publicKey }));
  a.get("/ping", (c) => c.json({ email: c.get("accessEmail") }));
  return a;
}

const call = (token: string | undefined, bindings: Bindings = enforced) =>
  testApp().request("/ping", { headers: token ? { "Cf-Access-Jwt-Assertion": token } : {} }, bindings);

describe("accessMiddleware", () => {
  it("rejects a request without the Access header", async () => {
    const res = await call(undefined);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
  });

  it("rejects a token signed by another key", async () => {
    expect((await call(await sign(other.privateKey))).status).toBe(401);
  });

  it("rejects a token for another audience", async () => {
    expect((await call(await sign(good.privateKey, { aud: "someone-else" }))).status).toBe(401);
  });

  it("rejects a token from another issuer", async () => {
    expect((await call(await sign(good.privateKey, { iss: "https://evil.cloudflareaccess.com" }))).status).toBe(401);
  });

  it("rejects an expired token", async () => {
    const past = Math.floor(Date.now() / 1000) - 60;
    expect((await call(await sign(good.privateKey, { exp: past }))).status).toBe(401);
  });

  it("accepts a valid token and exposes the email", async () => {
    const res = await call(await sign(good.privateKey));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ email: "owner@example.com" });
  });

  it("accepts the team domain pasted as a URL with a trailing slash", async () => {
    const res = await call(await sign(good.privateKey), { ...enforced, ACCESS_TEAM_DOMAIN: `https://${TEAM}/` });
    expect(res.status).toBe(200);
  });

  it("fails closed when Access is not configured", async () => {
    const res = await call(await sign(good.privateKey), { ...enforced, ACCESS_TEAM_DOMAIN: "", ACCESS_AUD: "" });
    expect(res.status).toBe(401);
  });

  it("skips the check only when ACCESS_DEV_BYPASS is exactly \"1\"", async () => {
    expect((await call(undefined, { ...enforced, ACCESS_DEV_BYPASS: "1" })).status).toBe(200);
    expect((await call(undefined, { ...enforced, ACCESS_DEV_BYPASS: "true" })).status).toBe(401);
  });
});

describe("/api/* is protected", () => {
  it("returns 401 for /api/health without a token when bypass is off", async () => {
    const res = await worker.fetch(new Request("http://localhost/api/health"), enforced);
    expect(res.status).toBe(401);
  });
});
