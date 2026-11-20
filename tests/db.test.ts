import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { ulid } from "../src/shared/ulid";
import { getDb } from "../src/worker/db/client";
import { pushSubscriptions } from "../src/worker/db/schema";

const row = (endpoint: string) => ({
  id: ulid(),
  endpoint,
  p256dh: "p",
  auth: "a",
  deviceLabel: "Test device",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});

describe("push_subscriptions", () => {
  it("rejects a second row with the same endpoint", async () => {
    const db = getDb(env);
    await db.insert(pushSubscriptions).values(row("https://push.example/1"));
    const err = await db
      .insert(pushSubscriptions)
      .values(row("https://push.example/1"))
      .then(() => null, (e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect(String((err as Error).cause)).toMatch(/UNIQUE constraint failed: push_subscriptions\.endpoint/);
  });
});

describe("ulid", () => {
  it("returns 26 Crockford base32 characters", () => {
    expect(ulid()).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
  });

  it("sorts by creation time", async () => {
    const a = ulid();
    await new Promise((r) => setTimeout(r, 2));
    const b = ulid();
    expect([b, a].sort()).toEqual([a, b]);
  });
});
