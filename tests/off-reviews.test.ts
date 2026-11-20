import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../src/worker/db/client";
import { checkins, offPeriods } from "../src/worker/db/schema";
import { call, createRoutine, createSession, json, onboard, resetDb } from "./helpers/api";

const db = getDb(env);
const EARLIER = new Date("2026-11-10T05:00:00Z");
const TOMORROW = new Date("2026-11-21T05:00:00Z");

beforeEach(async () => {
  await resetDb();
  await onboard();
});

describe("Off mode", () => {
  it("POST /off twice keeps one open period", async () => {
    const first = await call("POST", "/off", { reason: "sick" });
    expect(first.status).toBe(201);
    const second = await call("POST", "/off", {});
    expect(second.status).toBe(200);
    const rows = await db.select().from(offPeriods);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ startDate: "2026-11-20", endDate: null, reason: "sick" });
  });

  it("DELETE on the start day removes the period, so today is active", async () => {
    await call("POST", "/off", {});
    expect((await json<{ is_off: boolean }>(call("GET", "/today"))).is_off).toBe(true);
    expect((await call("DELETE", "/off")).status).toBe(204);
    expect(await db.select().from(offPeriods)).toEqual([]);
    expect((await json<{ is_off: boolean }>(call("GET", "/today"))).is_off).toBe(false);
  });

  it("DELETE after the start day ends it yesterday", async () => {
    await call("POST", "/off", {});
    await call("DELETE", "/off", undefined, { now: new Date("2026-11-23T05:00:00Z") });
    const [row] = await db.select().from(offPeriods);
    expect(row).toMatchObject({ startDate: "2026-11-20", endDate: "2026-11-22" });
  });

  it("DELETE with nothing open → 204", async () => {
    expect((await call("DELETE", "/off")).status).toBe(204);
  });

  it("GET /off returns the open period, or null", async () => {
    expect(await json(call("GET", "/off"))).toEqual({ period: null });
    await call("POST", "/off", { reason: "sick" });
    const body = await json<{ period: { start_date: string; end_date: null; reason: string } }>(call("GET", "/off"));
    expect(body.period).toMatchObject({ start_date: "2026-11-20", end_date: null, reason: "sick" });
    await call("DELETE", "/off", undefined, { now: new Date("2026-11-23T05:00:00Z") });
    expect(await json(call("GET", "/off"))).toEqual({ period: null });
  });
});

describe("PUT /reviews/:date", () => {
  type ReviewRes = { review: { date: string; mode: string; sessions_done: string[] }; checkins_written: number };

  it("upserts one row per date", async () => {
    await call("PUT", "/reviews/2026-11-20", { mode: "normal", sessions_done: [], note: "a" });
    const res = await call("PUT", "/reviews/2026-11-20", { mode: "minimum", sessions_done: [], tomorrow_target: "closures" });
    expect(res.status).toBe(200);
    const body = await json<ReviewRes>(res);
    expect(body.review).toMatchObject({ date: "2026-11-20", mode: "minimum", tomorrow_target: "closures", note: null });
  });

  it("normal mode writes full for routines in done sessions without a check-in; never overwrites", async () => {
    const s1 = await createSession("S1");
    const s2 = await createSession("S2");
    const a = await createRoutine({ name: "A", session_id: s1 }, { now: EARLIER });
    const b = await createRoutine({ name: "B", session_id: s1 }, { now: EARLIER });
    const other = await createRoutine({ name: "C", session_id: s2 }, { now: EARLIER });
    await call("PUT", "/checkins", { routine_id: b, value: "minimum", source: "app" });

    const body = await json<ReviewRes>(call("PUT", "/reviews/2026-11-20", { mode: "normal", sessions_done: [s1] }));
    expect(body.checkins_written).toBe(1);
    const rows = await db.select().from(checkins);
    const by = Object.fromEntries(rows.map((r) => [r.routineId, r]));
    expect(by[a]).toMatchObject({ value: "full", source: "review", date: "2026-11-20" });
    expect(by[b]).toMatchObject({ value: "minimum", source: "app" });
    expect(by[other]).toBeUndefined();
  });

  it("minimum mode writes minimum", async () => {
    const s1 = await createSession("S1");
    const a = await createRoutine({ session_id: s1 }, { now: EARLIER });
    await call("PUT", "/reviews/2026-11-20", { mode: "minimum", sessions_done: [s1] });
    const [row] = await db.select().from(checkins);
    expect(row).toMatchObject({ routineId: a, value: "minimum", source: "review" });
  });

  it("skips routines not scheduled that weekday, and off mode writes nothing", async () => {
    const s1 = await createSession("S1");
    await createRoutine({ session_id: s1, days: "1111011" }, { now: EARLIER }); // not Friday
    const body = await json<ReviewRes>(call("PUT", "/reviews/2026-11-20", { mode: "normal", sessions_done: [s1] }));
    expect(body.checkins_written).toBe(0);
    await createRoutine({ session_id: s1, name: "Fri" }, { now: EARLIER });
    const off = await json<ReviewRes>(call("PUT", "/reviews/2026-11-20", { mode: "off", sessions_done: [s1] }));
    expect(off.checkins_written).toBe(0);
    expect(await db.select().from(checkins)).toEqual([]);
  });

  it("re-saving with mode minimum updates check-ins the review wrote, not app ones", async () => {
    const s1 = await createSession("S1");
    const a = await createRoutine({ name: "A", session_id: s1 }, { now: EARLIER });
    const b = await createRoutine({ name: "B", session_id: s1 }, { now: EARLIER });
    await call("PUT", "/checkins", { routine_id: b, value: "full", source: "app" });
    await call("PUT", "/reviews/2026-11-20", { mode: "normal", sessions_done: [s1] });
    await call("PUT", "/reviews/2026-11-20", { mode: "minimum", sessions_done: [s1] });
    const by = Object.fromEntries((await db.select().from(checkins)).map((r) => [r.routineId, r]));
    expect(by[a]).toMatchObject({ value: "minimum", source: "review" });
    expect(by[b]).toMatchObject({ value: "full", source: "app" });
  });

  it("unchecking a session or switching to off removes check-ins the review wrote", async () => {
    const s1 = await createSession("S1");
    const s2 = await createSession("S2");
    const a = await createRoutine({ name: "A", session_id: s1 }, { now: EARLIER });
    const b = await createRoutine({ name: "B", session_id: s2 }, { now: EARLIER });
    await call("PUT", "/reviews/2026-11-20", { mode: "normal", sessions_done: [s1, s2] });
    await call("PUT", "/reviews/2026-11-20", { mode: "normal", sessions_done: [s2] });
    expect((await db.select().from(checkins)).map((r) => r.routineId)).toEqual([b]);
    await call("PUT", "/reviews/2026-11-20", { mode: "off", sessions_done: [s2] });
    expect(await db.select().from(checkins)).toEqual([]);
    expect(a).toBeTruthy();
  });

  it("future date → 422 future_date; unknown session → 422 unknown_session; bad date → 400", async () => {
    const future = await call("PUT", "/reviews/2026-11-21", { mode: "normal", sessions_done: [] });
    expect(future.status).toBe(422);
    expect(await future.json()).toEqual({ error: "future_date" });
    const unknown = await call("PUT", "/reviews/2026-11-20", { mode: "normal", sessions_done: ["nope"] });
    expect(unknown.status).toBe(422);
    expect(await unknown.json()).toEqual({ error: "unknown_session" });
    expect((await call("PUT", "/reviews/2026-13-01", { mode: "normal", sessions_done: [] })).status).toBe(400);
  });

  it("a review saved tonight is accepted after midnight for the same day", async () => {
    // 01:00 Jakarta on the 21st is still the 20th (day_end 03:00); TOMORROW noon is not.
    expect((await call("PUT", "/reviews/2026-11-20", { mode: "normal", sessions_done: [] }, { now: new Date("2026-11-20T18:00:00Z") })).status).toBe(200);
    expect((await call("PUT", "/reviews/2026-11-21", { mode: "normal", sessions_done: [] }, { now: TOMORROW })).status).toBe(200);
  });
});
