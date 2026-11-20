import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../src/worker/db/client";
import { checkins } from "../src/worker/db/schema";
import { call, createRoutine, json, onboard, resetDb } from "./helpers/api";

type Checkin = { id: string; date: string; routine_id: string; value: string; source: string; created_at: string; updated_at: string };

let routineId: string;

beforeEach(async () => {
  await resetDb();
  await onboard();
  routineId = await createRoutine({}, { now: new Date("2026-11-10T05:00:00Z") });
});

const put = (body: Record<string, unknown>, now?: Date) =>
  call("PUT", "/checkins", { routine_id: routineId, value: "full", source: "app", ...body }, now ? { now } : {});

describe("PUT /checkins", () => {
  it("without date uses the server's today", async () => {
    const res = await put({});
    expect(res.status).toBe(200);
    expect(await json<Checkin>(res)).toMatchObject({ date: "2026-11-20", routine_id: routineId, value: "full", source: "app" });
  });

  it("00:40 local (before day_end) lands on the previous date", async () => {
    const c = await json<Checkin>(put({ source: "notification" }, new Date("2026-11-20T17:40:00Z")));
    expect(c.date).toBe("2026-11-20");
  });

  it("full then minimum on the same day → one row, last value wins", async () => {
    const first = await json<Checkin>(put({}));
    const second = await json<Checkin>(put({ value: "minimum" }, new Date("2026-11-20T06:00:00Z")));
    expect(second).toMatchObject({ id: first.id, created_at: first.created_at, value: "minimum" });
    expect(second.updated_at).not.toBe(first.updated_at);
    expect(await getDb(env).select().from(checkins)).toHaveLength(1);
  });

  it("accepts an explicit past date", async () => {
    expect((await json<Checkin>(put({ date: "2026-11-19" }))).date).toBe("2026-11-19");
  });

  it("rejects a future date with 422 future_date", async () => {
    const res = await put({ date: "2026-11-21" });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "future_date" });
  });

  it.each([[{ date: "2026-02-30" }], [{ value: "maybe" }], [{ source: "cron" }]])("rejects %j with 400", async (over) => {
    expect((await put(over)).status).toBe(400);
  });

  it("unknown routine → 422 unknown_routine", async () => {
    const res = await put({ routine_id: "nope" });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "unknown_routine" });
  });

  it("archived routine → 422 archived_routine", async () => {
    await call("DELETE", `/routines/${routineId}`);
    const res = await put({});
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "archived_routine" });
  });

  it("a tap on yesterday's notification still saves after the routine was archived today", async () => {
    await call("DELETE", `/routines/${routineId}`);
    const res = await put({ date: "2026-11-19", source: "notification" });
    expect(res.status).toBe(200);
  });

  it("a date before the routine existed → 422 routine_not_started", async () => {
    const res = await put({ date: "2026-11-01" });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "routine_not_started" });
  });

  it("before onboarding → 409", async () => {
    await resetDb();
    expect((await call("PUT", "/checkins", { routine_id: "x", value: "full", source: "app" })).status).toBe(409);
  });
});
