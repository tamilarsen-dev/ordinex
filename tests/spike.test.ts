import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../src/worker/db/client";
import { spikeActions } from "../src/worker/db/schema";
import { createApp } from "../src/worker/index";

const post = (body: unknown) =>
  createApp().request(
    "/api/spike/actions",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
    env,
  );

beforeEach(async () => {
  await getDb(env).delete(spikeActions);
});

describe("POST /api/spike/actions", () => {
  it("records a Full tap", async () => {
    const res = await post({ action: "full" });
    expect(res.status).toBe(201);
    const body = await res.json<{ id: string; created_at: string }>();
    expect(body.id).toHaveLength(26);
    expect(body.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    const rows = await getDb(env).select().from(spikeActions);
    expect(rows).toEqual([{ id: body.id, action: "full", createdAt: body.created_at }]);
  });

  it("rejects an unknown action", async () => {
    expect((await post({ action: "maybe" })).status).toBe(400);
  });
});

describe("GET /api/spike/actions", () => {
  it("returns the 10 newest taps, newest first", async () => {
    for (let i = 0; i < 12; i++) await post({ action: i % 2 ? "minimum" : "full" });
    const res = await createApp().request("/api/spike/actions", {}, env);
    const list = await res.json<{ id: string; action: string; created_at: string }[]>();
    expect(list).toHaveLength(10);
    const ids = list.map((r) => r.id);
    expect(ids).toEqual([...ids].sort().reverse());
  });
});
