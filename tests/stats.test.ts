import { beforeEach, describe, expect, it } from "vitest";
import { consistency, type StatCell } from "../src/worker/domain/stats";
import { call, createRoutine, json, onboard, resetDb } from "./helpers/api";

const cell = (over: Partial<StatCell>): StatCell => ({
  date: "2026-11-01",
  scheduled: true,
  off: false,
  value: null,
  isToday: false,
  ...over,
});

describe("consistency", () => {
  it("(full + minimum) / scheduled non-off days", () => {
    const cells = [cell({ value: "full" }), cell({ value: "full" }), cell({ value: "full" }), cell({ value: "minimum" }), cell({})];
    expect(consistency(cells)).toBe(0.8);
  });

  it("excludes off days, value-off days and unscheduled days", () => {
    const cells = [cell({ value: "full" }), cell({ off: true }), cell({ value: "off" }), cell({ scheduled: false }), cell({ value: "missed" })];
    expect(consistency(cells)).toBe(0.5);
  });

  it("today counts only once it has full/minimum", () => {
    expect(consistency([cell({ value: "full" }), cell({ isToday: true })])).toBe(1);
    expect(consistency([cell({}), cell({ isToday: true, value: "full" })])).toBe(0.5);
  });

  it("nothing countable → null", () => {
    expect(consistency([cell({ off: true }), cell({ isToday: true })])).toBeNull();
  });
});

type Stats = {
  from: string;
  to: string;
  routines: {
    id: string;
    archived: boolean;
    cells: { date: string; scheduled: boolean; off: boolean; value: string | null }[];
    consistency_7: number | null;
    consistency_28: number | null;
  }[];
  reviews: { done: number; total: number };
};

describe("GET /stats", () => {
  beforeEach(async () => {
    await resetDb();
    await onboard();
  });

  it("before onboarding → 409", async () => {
    await resetDb();
    expect((await call("GET", "/stats")).status).toBe(409);
  });

  it("default window is 90 days ending today", async () => {
    await createRoutine();
    const s = await json<Stats>(call("GET", "/stats"));
    expect(s).toMatchObject({ from: "2026-08-23", to: "2026-11-20" });
    expect(s.routines[0]?.cells).toHaveLength(90);
  });

  it.each(["0", "400", "abc"])("days=%s → 400", async (days) => {
    expect((await call("GET", `/stats?days=${days}`)).status).toBe(400);
  });

  it("days before the routine existed are not scheduled; consistency uses the rules", async () => {
    const id = await createRoutine({}, { now: new Date("2026-11-18T05:00:00Z") });
    await call("PUT", "/checkins", { routine_id: id, date: "2026-11-18", value: "full", source: "app" });
    await call("PUT", "/checkins", { routine_id: id, date: "2026-11-19", value: "missed", source: "app" });
    const s = await json<Stats>(call("GET", "/stats?days=7"));
    const r = s.routines[0]!;
    expect(r.cells.map((c) => [c.date, c.scheduled, c.value])).toEqual([
      ["2026-11-14", false, null],
      ["2026-11-15", false, null],
      ["2026-11-16", false, null],
      ["2026-11-17", false, null],
      ["2026-11-18", true, "full"],
      ["2026-11-19", true, "missed"],
      ["2026-11-20", true, null],
    ]);
    expect(r.consistency_7).toBe(0.5);
    expect(r.consistency_28).toBe(0.5);
  });

  it("marks off days and counts review completion", async () => {
    await createRoutine({}, { now: new Date("2026-11-10T05:00:00Z") });
    await call("PUT", "/reviews/2026-11-19", { mode: "off", sessions_done: [] });
    await call("PUT", "/reviews/2026-11-18", { mode: "normal", sessions_done: [] });
    const s = await json<Stats>(call("GET", "/stats?days=3"));
    expect(s.routines[0]?.cells.map((c) => c.off)).toEqual([false, true, false]);
    // 3 days, 19th off, today not reviewed → total 1, done 1.
    expect(s.reviews).toEqual({ done: 1, total: 1 });
  });

  it("includes routines archived inside the window", async () => {
    const id = await createRoutine({}, { now: new Date("2026-11-10T05:00:00Z") });
    await call("DELETE", `/routines/${id}`, undefined, { now: new Date("2026-11-19T05:00:00Z") });
    const s = await json<Stats>(call("GET", "/stats?days=3"));
    expect(s.routines[0]?.archived).toBe(true);
    expect(s.routines[0]?.cells.map((c) => c.scheduled)).toEqual([true, false, false]);
  });
});

describe("GET /stats days (D22)", () => {
  beforeEach(async () => {
    await resetDb();
    await onboard();
  });

  it("returns one row per day with the saved review and the off flag", async () => {
    await call("PUT", "/reviews/2026-11-19", { mode: "minimum", sessions_done: [], tomorrow_target: "graphs", note: "tired" });
    await call("POST", "/off", {});
    type Day = { date: string; off: boolean; review: { mode: string; tomorrow_target: string | null; note: string | null } | null };
    const s = await json<{ days: Day[] }>(call("GET", "/stats?days=3"));
    expect(s.days.map((d) => d.date)).toEqual(["2026-11-18", "2026-11-19", "2026-11-20"]);
    expect(s.days[0]).toMatchObject({ off: false, review: null });
    expect(s.days[1]).toMatchObject({ off: false, review: { mode: "minimum", tomorrow_target: "graphs", note: "tired" } });
    expect(s.days[2]).toMatchObject({ off: true, review: null });
  });
});
