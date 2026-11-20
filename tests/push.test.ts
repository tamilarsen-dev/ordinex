import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../src/worker/db/client";
import { pushSubscriptions, settings } from "../src/worker/db/schema";
import type { Bindings } from "../src/worker/env";
import { createApp } from "../src/worker/index";
import { defaultDeps } from "../src/worker/deps";
import { sendPush } from "../src/worker/push/send";
import { routineTestPayload, TEST_PAYLOAD } from "../src/worker/routes/push";
import { resetDb } from "./helpers/db";
import { makeSubscriptionKeys, makeVapidKeys } from "./helpers/push-keys";

let bindings: Bindings;

beforeAll(async () => {
  const vapid = await makeVapidKeys();
  bindings = {
    ...env,
    VAPID_PUBLIC_KEY: vapid.publicKey,
    VAPID_PRIVATE_KEY: vapid.privateKey,
    VAPID_SUBJECT: "mailto:test@example.com",
  };
});

beforeEach(async () => {
  await getDb(env).delete(pushSubscriptions);
});

type Call = { url: string; init: RequestInit };
function stubFetch(statusFor: (url: string) => number) {
  const calls: Call[] = [];
  const fetchFn: typeof fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    calls.push({ url, init: init ?? {} });
    return new Response(null, { status: statusFor(url) });
  };
  return { calls, fetchFn };
}

async function subscribe(app: ReturnType<typeof createApp>, endpoint: string, deviceLabel = "Android Chrome") {
  const keys = await makeSubscriptionKeys();
  return app.request(
    "/api/push/subscriptions",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ endpoint, keys, device_label: deviceLabel }),
    },
    bindings,
  );
}

describe("POST /api/push/subscriptions", () => {
  it("stores one row per endpoint and updates it on re-subscribe", async () => {
    const app = createApp();
    expect((await subscribe(app, "https://push.example/a", "Phone")).status).toBe(201);
    expect((await subscribe(app, "https://push.example/a", "Phone (reinstalled)")).status).toBe(201);
    const rows = await getDb(env).select().from(pushSubscriptions);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.deviceLabel).toBe("Phone (reinstalled)");
  });

  it("rejects an invalid body", async () => {
    const res = await createApp().request(
      "/api/push/subscriptions",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ endpoint: "nope", keys: { p256dh: "x", auth: "y" }, device_label: "x" }),
      },
      bindings,
    );
    expect(res.status).toBe(400);
  });
});

describe("DELETE /api/push/subscriptions", () => {
  it("removes the device", async () => {
    const app = createApp();
    await subscribe(app, "https://push.example/a");
    const res = await app.request(
      "/api/push/subscriptions",
      { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: "https://push.example/a" }) },
      bindings,
    );
    expect(res.status).toBe(204);
    expect(await getDb(env).select().from(pushSubscriptions)).toHaveLength(0);
  });
});

describe("GET /api/push/vapid-public-key", () => {
  it("returns the public key", async () => {
    const res = await createApp().request("/api/push/vapid-public-key", {}, bindings);
    expect(await res.json()).toEqual({ key: bindings.VAPID_PUBLIC_KEY });
  });

  it.each([
    ["the whole generator line was pasted", () => `VAPID_PUBLIC_KEY=${bindings.VAPID_PUBLIC_KEY}`],
    ["the private JWK was pasted", () => bindings.VAPID_PRIVATE_KEY],
    ["it is empty", () => ""],
  ])("explains a misconfigured key when %s", async (_case, value) => {
    const res = await createApp().request("/api/push/vapid-public-key", {}, { ...bindings, VAPID_PUBLIC_KEY: value() });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: "VAPID_PUBLIC_KEY is not a valid key. Run `npm run vapid:generate` and set both VAPID secrets again.",
    });
  });

  it("tolerates surrounding whitespace from a paste", async () => {
    const res = await createApp().request(
      "/api/push/vapid-public-key",
      {},
      { ...bindings, VAPID_PUBLIC_KEY: `  ${bindings.VAPID_PUBLIC_KEY}\n` },
    );
    expect(await res.json()).toEqual({ key: bindings.VAPID_PUBLIC_KEY });
  });
});

describe("POST /api/push/test", () => {
  it("sends to live devices and deletes gone ones (410)", async () => {
    const { fetchFn } = stubFetch((url) => (url.endsWith("/gone") ? 410 : 201));
    const app = createApp({ ...defaultDeps, fetchFn });
    await subscribe(app, "https://push.example/live");
    await subscribe(app, "https://push.example/gone");

    const res = await app.request("/api/push/test", { method: "POST" }, bindings);
    expect(await res.json()).toEqual({ sent: 1, removed: 1, failed: 0 });

    const rows = await getDb(env).select().from(pushSubscriptions);
    expect(rows.map((r) => r.endpoint)).toEqual(["https://push.example/live"]);
    expect(rows[0]?.lastOkAt).not.toBeNull();
  });

  it("deletes a device on 404 too", async () => {
    const { fetchFn } = stubFetch(() => 404);
    const app = createApp({ ...defaultDeps, fetchFn });
    await subscribe(app, "https://push.example/a");
    const res = await app.request("/api/push/test", { method: "POST" }, bindings);
    expect(await res.json()).toEqual({ sent: 0, removed: 1, failed: 0 });
  });

  it("keeps a device when the push service errors (500)", async () => {
    const { fetchFn } = stubFetch(() => 500);
    const app = createApp({ ...defaultDeps, fetchFn });
    await subscribe(app, "https://push.example/a");
    const res = await app.request("/api/push/test", { method: "POST" }, bindings);
    expect(await res.json()).toEqual({ sent: 0, removed: 0, failed: 1 });
    const [row] = await getDb(env).select().from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, "https://push.example/a"));
    expect(row?.lastOkAt).toBeNull();
  });
});

describe("sendPush", () => {
  it("builds an encrypted VAPID request inside workerd", async () => {
    const { calls, fetchFn } = stubFetch(() => 201);
    const keys = await makeSubscriptionKeys();
    const result = await sendPush(
      { endpoint: "https://push.example/x", ...keys },
      { title: "T", body: "B", actions: [], url: "/" },
      bindings,
      fetchFn,
    );
    expect(result).toEqual({ ok: true, status: 201 });
    const headers = new Headers(calls[0]?.init.headers);
    expect(headers.get("authorization")).toMatch(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]+$/);
    expect(headers.get("content-encoding")).toBe("aes128gcm");
    expect(headers.get("ttl")).toBe("3600");
    expect(headers.get("urgency")).toBe("high");
  });
});

describe("POST /api/push/test with a routine", () => {
  it("builds a routine push with Full/Minimum and today's check-in target", () => {
    const payload = routineTestPayload(
      { id: "01R", name: "DSA", afterWhat: "after closing the shop", minimumVersion: "1 easy problem" },
      "2026-11-20",
    );
    expect(payload).toEqual({
      title: "DSA",
      body: "after closing the shop. Minimum: 1 easy problem.",
      tag: "routine-01R",
      actions: [
        { action: "full", title: "Full" },
        { action: "minimum", title: "Minimum" },
      ],
      checkin: { routine_id: "01R", date: "2026-11-20" },
      url: "/",
    });
  });

  it("drops the cue sentence when after_what is empty", () => {
    const payload = routineTestPayload({ id: "01R", name: "DSA", afterWhat: "", minimumVersion: "1 easy problem" }, "2026-11-20");
    expect(payload.body).toBe("Minimum: 1 easy problem.");
  });

  it("the plain test push has only an Open action", async () => {
    const { calls, fetchFn } = stubFetch(() => 201);
    const app = createApp({ ...defaultDeps, fetchFn });
    await subscribe(app, "https://push.example/a");
    expect(TEST_PAYLOAD.actions).toEqual([{ action: "open", title: "Open" }]);
    const res = await app.request("/api/push/test", { method: "POST" }, bindings);
    expect(await res.json()).toEqual({ sent: 1, removed: 0, failed: 0 });
    expect(calls).toHaveLength(1);
  });

  it("unknown routine → 422 unknown_routine", async () => {
    await resetDb();
    await getDb(env).insert(settings).values({ id: 1, name: "Tester", timezone: "Asia/Jakarta", createdAt: "x", updatedAt: "x" });
    const res = await createApp().request(
      "/api/push/test",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ routine_id: "nope" }) },
      bindings,
    );
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "unknown_routine" });
  });
});

describe("GET /api/push/subscriptions", () => {
  it("lists devices without their keys", async () => {
    const app = createApp();
    await subscribe(app, "https://push.example/a", "Android Chrome");
    const res = await app.request("/api/push/subscriptions", {}, bindings);
    expect(res.status).toBe(200);
    const list = await res.json<Record<string, unknown>[]>();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ device_label: "Android Chrome", endpoint: "https://push.example/a", last_ok_at: null });
    expect(list[0]).not.toHaveProperty("p256dh");
    expect(list[0]).not.toHaveProperty("auth");
  });
});
