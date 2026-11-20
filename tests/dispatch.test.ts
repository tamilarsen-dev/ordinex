import { env } from "cloudflare:workers";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../src/worker/db/client";
import { notificationLog, pushSubscriptions } from "../src/worker/db/schema";
import { defaultDeps } from "../src/worker/deps";
import { bundlePayload, dayMinute, dispatch, inQuietHours, todaysReminders } from "../src/worker/domain/dispatch";
import { loadSettings } from "../src/worker/domain/day";
import type { Bindings } from "../src/worker/env";
import { call, createRoutine, onboard, resetDb } from "./helpers/api";
import { makeSubscriptionKeys, makeVapidKeys } from "./helpers/push-keys";

const db = getDb(env);
let bindings: Bindings;

/** Jakarta is UTC+7: local "2026-11-20 21:00" → a Date. */
const at = (local: string, date = "2026-11-20") => new Date(Date.parse(`${date}T${local}:00Z`) - 7 * 3600_000);

function stubFetch(status = 201) {
  const calls: string[] = [];
  const fetchFn: typeof fetch = async (input) => {
    calls.push(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    return new Response(null, { status });
  };
  return { calls, fetchFn };
}

const run = (now: Date, fetchFn: typeof fetch) => dispatch(db, bindings, { ...defaultDeps, fetchFn, now: () => now }, now);

beforeAll(async () => {
  const vapid = await makeVapidKeys();
  bindings = { ...env, VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey, VAPID_SUBJECT: "mailto:test@example.com" };
});

beforeEach(async () => {
  await resetDb();
  await db.delete(pushSubscriptions);
  await onboard({ checkin_time: "21:30", morning_time: "06:30", quiet_start: "22:30", quiet_end: "06:00", bundle_window_min: 15 });
  const keys = await makeSubscriptionKeys();
  await db.insert(pushSubscriptions).values({
    id: "sub1",
    endpoint: "https://push.example/phone",
    p256dh: keys.p256dh,
    auth: keys.auth,
    deviceLabel: "Phone",
    createdAt: "2026-11-01T00:00:00Z",
    updatedAt: "2026-11-01T00:00:00Z",
  });
});

describe("time helpers", () => {
  it("dayMinute counts from day_end, so after-midnight times sort last", () => {
    expect(dayMinute("03:00", "03:00")).toBe(0);
    expect(dayMinute("23:00", "03:00")).toBe(20 * 60);
    expect(dayMinute("00:30", "03:00")).toBe(21 * 60 + 30);
  });

  it("quiet hours wrap past midnight; equal start and end means none", () => {
    expect(inQuietHours("23:00", "22:30", "06:00")).toBe(true);
    expect(inQuietHours("05:59", "22:30", "06:00")).toBe(true);
    expect(inQuietHours("06:00", "22:30", "06:00")).toBe(false);
    expect(inQuietHours("13:00", "12:00", "14:00")).toBe(true);
    expect(inQuietHours("13:00", "12:00", "12:00")).toBe(false);
  });
});

describe("dispatch", () => {
  it("sends a routine reminder once, even if the cron runs again", async () => {
    await createRoutine({ time: "21:00" }, { now: at("08:00") });
    const f = stubFetch();
    expect(await run(at("21:00"), f.fetchFn)).toMatchObject({ status: "sent", date: "2026-11-20", sent: 1 });
    expect(await run(at("21:05"), f.fetchFn)).toEqual({ status: "nothing_due" });
    expect(f.calls).toHaveLength(1);
    expect(await db.select().from(notificationLog)).toHaveLength(1);
  });

  it("catches up a late run within 15 minutes, not after", async () => {
    await createRoutine({ name: "A", time: "21:00" }, { now: at("08:00") });
    await createRoutine({ name: "B", time: "20:00" }, { now: at("08:00") });
    const f = stubFetch();
    const r = await run(at("21:14"), f.fetchFn);
    expect(r).toMatchObject({ status: "sent" });
    expect((r as { reminders: string[] }).reminders).toHaveLength(1);
  });

  it("skips a routine that already has a check-in today", async () => {
    const id = await createRoutine({ time: "21:00" }, { now: at("08:00") });
    await call("PUT", "/checkins", { routine_id: id, value: "full", source: "app" }, { now: at("20:00") });
    expect(await run(at("21:00"), stubFetch().fetchFn)).toEqual({ status: "nothing_due" });
  });

  it("bundles reminders due within bundle_window_min into one push", async () => {
    await createRoutine({ time: "21:20" }, { now: at("08:00") });
    const f = stubFetch();
    const r = await run(at("21:20"), f.fetchFn);
    expect(r).toMatchObject({ status: "sent", reminders: [expect.stringMatching(/^routine:/), "checkin"] });
    expect(await run(at("21:30"), f.fetchFn)).toEqual({ status: "nothing_due" });
    expect(f.calls).toHaveLength(1);
  });

  it("logs skipped_quiet in quiet hours and never sends it later", async () => {
    await createRoutine({ time: "23:00" }, { now: at("08:00") });
    const f = stubFetch();
    expect(await run(at("23:00"), f.fetchFn)).toMatchObject({ status: "skipped_quiet" });
    expect(await run(at("23:05"), f.fetchFn)).toEqual({ status: "nothing_due" });
    expect(f.calls).toHaveLength(0);
    expect((await db.select().from(notificationLog))[0]).toMatchObject({ status: "skipped_quiet" });
  });

  it("logs skipped_cap once the daily push cap is reached", async () => {
    await call("PATCH", "/settings", { max_push_per_day: 1 });
    await createRoutine({ name: "A", time: "08:00" }, { now: at("07:00") });
    await createRoutine({ name: "B", time: "12:00" }, { now: at("07:00") });
    const f = stubFetch();
    expect(await run(at("08:00"), f.fetchFn)).toMatchObject({ status: "sent" });
    expect(await run(at("12:00"), f.fetchFn)).toMatchObject({ status: "skipped_cap" });
    expect(f.calls).toHaveLength(1);
  });

  it("does nothing on an off day", async () => {
    await createRoutine({ time: "21:00" }, { now: at("08:00") });
    await call("POST", "/off", {}, { now: at("09:00") });
    expect(await run(at("21:00"), stubFetch().fetchFn)).toEqual({ status: "off" });
  });

  it("marks the log failed when no device accepts the push, and does not retry", async () => {
    await createRoutine({ time: "21:00" }, { now: at("08:00") });
    const f = stubFetch(500);
    expect(await run(at("21:00"), f.fetchFn)).toMatchObject({ status: "failed", failed: 1 });
    expect((await db.select().from(notificationLog))[0]).toMatchObject({ status: "failed" });
    expect(await run(at("21:05"), f.fetchFn)).toEqual({ status: "nothing_due" });
  });

  it("removes a subscription the push service says is gone", async () => {
    await createRoutine({ time: "21:00" }, { now: at("08:00") });
    expect(await run(at("21:00"), stubFetch(410).fetchFn)).toMatchObject({ status: "failed", removed: 1 });
    expect(await db.select().from(pushSubscriptions)).toEqual([]);
  });

  it("a reminder after midnight belongs to the day before (day_end 03:00)", async () => {
    await call("PATCH", "/settings", { quiet_start: "00:00", quiet_end: "00:00" });
    await createRoutine({ time: "00:30" }, { now: at("08:00") });
    expect(await run(at("00:30", "2026-11-21"), stubFetch().fetchFn)).toMatchObject({ status: "sent", date: "2026-11-20" });
  });

  it("two runs at the same moment send one push", async () => {
    await createRoutine({ time: "21:00" }, { now: at("08:00") });
    const f = stubFetch();
    const results = await Promise.all([run(at("21:00"), f.fetchFn), run(at("21:00"), f.fetchFn)]);
    expect(results.map((r) => r.status).sort()).toEqual(["already_claimed", "sent"].sort());
    expect(f.calls).toHaveLength(1);
  });
});

describe("todaysReminders", () => {
  it("morning reminder carries last night's target", async () => {
    await call("PUT", "/reviews/2026-11-19", { mode: "normal", sessions_done: [], tomorrow_target: "graphs" });
    const s = (await loadSettings(db))!;
    const morning = (await todaysReminders(db, s, "2026-11-20")).find((r) => r.kind === "morning");
    expect(morning).toMatchObject({ due: "06:30", payload: { body: "graphs" } });
  });

  it("nudge comes 2 h before check-in after a missed day, with Minimum for a single routine", async () => {
    const id = await createRoutine({ time: null, minimum_version: "1 page" }, { now: new Date("2026-11-18T05:00:00Z") });
    const s = (await loadSettings(db))!;
    const nudge = (await todaysReminders(db, s, "2026-11-20")).find((r) => r.kind === "nudge");
    expect(nudge).toMatchObject({
      due: "19:30",
      payload: { body: "Today, just the minimum: 1 page.", actions: [{ action: "minimum" }], checkin: { routine_id: id, date: "2026-11-20" } },
    });
  });

  it("checkin reminder disappears once tonight's review is saved", async () => {
    const s = (await loadSettings(db))!;
    expect((await todaysReminders(db, s, "2026-11-20")).some((r) => r.kind === "checkin")).toBe(true);
    await call("PUT", "/reviews/2026-11-20", { mode: "normal", sessions_done: [] });
    expect((await todaysReminders(db, s, "2026-11-20")).some((r) => r.kind === "checkin")).toBe(false);
  });

  it("a bundle opens the app; a single reminder keeps its own actions", async () => {
    await createRoutine({ time: "21:00" }, { now: at("08:00") });
    const s = (await loadSettings(db))!;
    const list = await todaysReminders(db, s, "2026-11-20");
    const routine = list.find((r) => r.kind === "routine")!;
    expect(bundlePayload([routine]).actions?.map((a) => a.action)).toEqual(["full", "minimum"]);
    const bundle = bundlePayload(list);
    expect(bundle).toMatchObject({ title: `${list.length} reminders`, actions: [{ action: "open" }] });
  });
});

describe("GET /push/log", () => {
  it("lists recent reminder decisions with the routine name, newest first", async () => {
    await createRoutine({ name: "Read", time: "21:00" }, { now: at("08:00") });
    await createRoutine({ name: "Late", time: "23:00" }, { now: at("08:00") });
    await run(at("21:00"), stubFetch().fetchFn);
    await run(at("23:00"), stubFetch().fetchFn);
    const rows = await (await call("GET", "/push/log")).json<{ kind: string; routine: string | null; status: string }[]>();
    expect(rows.map((r) => [r.kind, r.routine, r.status])).toEqual([
      ["routine", "Late", "skipped_quiet"],
      ["routine", "Read", "sent"],
    ]);
  });
});
