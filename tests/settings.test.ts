import { beforeEach, describe, expect, it } from "vitest";
import { call, json, onboard, resetDb } from "./helpers/api";

beforeEach(resetDb);

describe("GET /me", () => {
  it("before onboarding → { onboarded: false, settings: null }", async () => {
    const res = await call("GET", "/me");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ onboarded: false, settings: null });
  });
});

describe("PATCH /settings", () => {
  it("first PATCH without timezone → 422 settings_incomplete", async () => {
    const res = await call("PATCH", "/settings", { name: "Tester" });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "settings_incomplete" });
  });

  it("first PATCH with name+timezone → 200 with defaults", async () => {
    const body = await onboard();
    expect(body).toMatchObject({
      name: "Tester",
      timezone: "Asia/Jakarta",
      day_end: "03:00",
      identity: "",
      checkin_time: "21:30",
      morning_time: "06:30",
      quiet_start: "22:30",
      quiet_end: "06:00",
      max_push_per_day: null,
      bundle_window_min: 15,
      theme: "system",
    });
    expect(body).not.toHaveProperty("id");
    const me = await json<{ onboarded: boolean; settings: { name: string } }>(call("GET", "/me"));
    expect(me.onboarded).toBe(true);
    expect(me.settings.name).toBe("Tester");
  });

  it.each([
    [{ checkin_time: "25:00" }],
    [{ timezone: "Mars/Base" }],
    [{ unknown_field: 1 }],
    [{ theme: "neon" }],
    [{ max_push_per_day: -1 }],
  ])("rejects %j with 400 invalid_request", async (patch) => {
    await onboard();
    const res = await call("PATCH", "/settings", patch);
    expect(res.status).toBe(400);
    expect(await json(res)).toMatchObject({ error: "invalid_request" });
  });

  it("PATCH { max_push_per_day: null } clears a cap and bumps updated_at only", async () => {
    const first = await onboard({ max_push_per_day: 3 });
    expect(first.max_push_per_day).toBe(3);
    const res = await call("PATCH", "/settings", { max_push_per_day: null }, { now: new Date("2026-11-21T05:00:00Z") });
    const next = await json(res);
    expect(next.max_push_per_day).toBeNull();
    expect(next.created_at).toBe(first.created_at);
    expect(next.updated_at).not.toBe(first.updated_at);
  });
});
