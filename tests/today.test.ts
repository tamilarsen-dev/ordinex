import { beforeEach, describe, expect, it } from "vitest";
import { call, createRoutine, createSession, json, onboard, resetDb } from "./helpers/api";

type Today = {
  date: string;
  time: string;
  weekday: number;
  name: string;
  identity: string;
  is_off: boolean;
  checkin_open: boolean;
  review_done: boolean;
  review: { mode: string; sessions_done: string[]; tomorrow_target: string | null; note: string | null } | null;
  tomorrow_target: string | null;
  plan_week: { week_no: number; title: string; topics: string[] } | null;
  minimum_text: string;
  missed_yesterday: string[];
  sessions: { id: string; name: string }[];
  routines: { id: string; name: string; checkin: string | null }[];
};

const EARLIER = new Date("2026-11-10T05:00:00Z");
const today = (now?: Date) => json<Today>(call("GET", "/today", undefined, now ? { now } : {}));

beforeEach(resetDb);

describe("GET /today", () => {
  it("before onboarding → 409 not_onboarded", async () => {
    const res = await call("GET", "/today");
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "not_onboarded" });
  });

  describe("after onboarding", () => {
    beforeEach(async () => {
      await onboard({ identity: "I ship" });
    });

    it("returns the day, greeting data and no plan", async () => {
      expect(await today()).toMatchObject({
        date: "2026-11-20",
        weekday: 4,
        name: "Tester",
        identity: "I ship",
        is_off: false,
        review_done: false,
        tomorrow_target: null,
        plan_week: null,
        minimum_text: "",
        missed_yesterday: [],
        routines: [],
      });
    });

    it("lists only routines scheduled today, with their check-in", async () => {
      const weekdays = await createRoutine({ name: "Weekdays", days: "1111100" });
      const daily = await createRoutine({ name: "Daily" });
      await call("PUT", "/checkins", { routine_id: daily, value: "full", source: "app" });

      const fri = await today();
      expect(fri.routines.map((r) => [r.id, r.checkin])).toEqual([
        [weekdays, null],
        [daily, "full"],
      ]);
      const sat = await today(new Date("2026-11-21T05:00:00Z"));
      expect(sat.routines.map((r) => r.id)).toEqual([daily]);
    });

    it("minimum_text joins minimum versions by session order, then routine order", async () => {
      const s2 = await createSession("Second");
      const s1 = await createSession("First");
      await call("PATCH", `/sessions/${s1}`, { sort: 0 });
      await call("PATCH", `/sessions/${s2}`, { sort: 1 });
      await createRoutine({ name: "B", minimum_version: "1 easy problem", session_id: s2 });
      await createRoutine({ name: "A", minimum_version: "1 commit", session_id: s1 });
      await createRoutine({ name: "C", minimum_version: "10 min English", session_id: s1 });
      expect((await today()).minimum_text).toBe("1 commit, 10 min English, 1 easy problem");
    });

    it("checkin_open follows checkin_time and stays open until day_end", async () => {
      expect((await today()).checkin_open).toBe(false);
      expect((await today(new Date("2026-11-20T14:30:00Z"))).checkin_open).toBe(true);
      const late = await today(new Date("2026-11-20T18:00:00Z"));
      expect(late).toMatchObject({ date: "2026-11-20", checkin_open: true });
    });

    it("tomorrow_target comes from yesterday's review; review_done from today's", async () => {
      await call("PUT", "/reviews/2026-11-19", { mode: "normal", sessions_done: [], tomorrow_target: "closures & scope" });
      expect((await today()).tomorrow_target).toBe("closures & scope");
      await call("PUT", "/reviews/2026-11-20", { mode: "normal", sessions_done: [] });
      expect((await today()).review_done).toBe(true);
    });

    it("review is today's saved review, so editing the check-in starts from it (D21)", async () => {
      expect((await today()).review).toBeNull();
      const s = await createSession("Main");
      await call("PUT", "/reviews/2026-11-19", { mode: "off", sessions_done: [], tomorrow_target: "old" });
      await call("PUT", "/reviews/2026-11-20", { mode: "minimum", sessions_done: [s], tomorrow_target: "trees", note: "tired" });
      expect((await today()).review).toEqual({ mode: "minimum", sessions_done: [s], tomorrow_target: "trees", note: "tired" });
    });

    it("plan_week shows the current week of the active plan", async () => {
      await call("PUT", "/plan", {
        name: "Prep",
        start_date: "2026-11-16",
        weeks: [{ week_no: 1, title: "terminal, Git, JS core", topics: ["closures"] }],
      });
      expect((await today()).plan_week).toEqual({ week_no: 1, title: "terminal, Git, JS core", topics: ["closures"] });
    });

    it("missed_yesterday lists a routine scheduled yesterday with no full/minimum", async () => {
      const missed = await createRoutine({ name: "Missed" }, { now: EARLIER });
      const done = await createRoutine({ name: "Done" }, { now: EARLIER });
      await createRoutine({ name: "Created today" });
      await call("PUT", "/checkins", { routine_id: done, date: "2026-11-19", value: "minimum", source: "app" });
      expect((await today()).missed_yesterday).toEqual([missed]);
    });

    it("missed_yesterday is empty when yesterday was off", async () => {
      await createRoutine({ name: "Missed" }, { now: EARLIER });
      await call("POST", "/off", {}, { now: new Date("2026-11-19T05:00:00Z") });
      await call("DELETE", "/off");
      expect((await today()).missed_yesterday).toEqual([]);
    });

    it("missed_yesterday is empty when yesterday's review was mode off", async () => {
      await createRoutine({ name: "Missed" }, { now: EARLIER });
      await call("PUT", "/reviews/2026-11-19", { mode: "off", sessions_done: [] });
      expect((await today()).missed_yesterday).toEqual([]);
    });

    it("returns the local wall-clock time for time-based copy", async () => {
      expect((await today()).time).toBe("12:00");
      expect((await today(new Date("2026-11-20T18:00:00Z"))).time).toBe("01:00");
    });

    it("follows a timezone change immediately", async () => {
      await call("PATCH", "/settings", { timezone: "America/Los_Angeles" });
      expect((await today()).date).toBe("2026-11-19");
    });
  });
});

describe("missed_yesterday and value off", () => {
  it("a routine checked in as off yesterday is not missed", async () => {
    await resetDb();
    await onboard();
    const id = await createRoutine({ name: "Rest" }, { now: EARLIER });
    await call("PUT", "/checkins", { routine_id: id, date: "2026-11-19", value: "off", source: "app" });
    expect((await today()).missed_yesterday).toEqual([]);
  });
});
