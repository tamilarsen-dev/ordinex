import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../src/worker/db/client";
import { routines } from "../src/worker/db/schema";
import { call, json, onboard, resetDb } from "./helpers/api";
import { createApp } from "../src/worker/index";

beforeEach(resetDb);

describe("D1 bound-parameter limit", () => {
  it("/today works with 120 routines scheduled today", async () => {
    await onboard();
    const ts = "2026-11-10T05:00:00.000Z";
    const rows = Array.from({ length: 120 }, (_, i) => ({
      id: `R${String(i).padStart(3, "0")}`,
      name: `Routine ${i}`,
      fullVersion: "full",
      minimumVersion: "min",
      color: "#2F80ED",
      sort: i,
      createdAt: ts,
      updatedAt: ts,
    }));
    const db = getDb(env);
    for (let i = 0; i < rows.length; i += 5) await db.insert(routines).values(rows.slice(i, i + 5));

    const res = await call("GET", "/today");
    expect(res.status).toBe(200);
    const body = await json<{ routines: unknown[]; missed_yesterday: string[] }>(res);
    expect(body.routines).toHaveLength(120);
    expect(body.missed_yesterday).toHaveLength(120);
  });
});

describe("error shape", () => {
  it("a malformed JSON body → 400 { error: invalid_request }", async () => {
    await onboard();
    const res = await createApp().request(
      "/api/settings",
      { method: "PATCH", headers: { "content-type": "application/json" }, body: "{not json" },
      env,
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_request" });
  });
});

describe("first onboarding", () => {
  it("two simultaneous first PATCH /settings both succeed with one row", async () => {
    const [a, b] = await Promise.all([
      call("PATCH", "/settings", { name: "Tester", timezone: "Asia/Jakarta" }),
      call("PATCH", "/settings", { name: "Tester", timezone: "Asia/Jakarta", checkin_time: "22:00" }),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const me = await json<{ onboarded: boolean }>(call("GET", "/me"));
    expect(me.onboarded).toBe(true);
  });
});
