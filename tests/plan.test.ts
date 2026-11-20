import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../src/worker/db/client";
import { planWeeks, plans } from "../src/worker/db/schema";
import { currentPlanWeek } from "../src/worker/domain/plan";
import { call, json, onboard, resetDb } from "./helpers/api";

type PlanRes = {
  plan: null | {
    id: string;
    name: string;
    start_date: string;
    weeks: { week_no: number; title: string; topics: string[] }[];
    current_week: number | null;
    current: { week_no: number; title: string; topics: string[] } | null;
  };
};

const body = {
  name: "Backend prep",
  start_date: "2026-11-16",
  weeks: [
    { week_no: 2, title: "HTTP", topics: ["status codes"] },
    { week_no: 1, title: "terminal, Git, JS core", topics: ["closures", "git rebase"] },
  ],
};

beforeEach(resetDb);

describe("currentPlanWeek", () => {
  it("counts weeks from start_date", () => {
    expect(currentPlanWeek("2026-11-16", "2026-11-16")).toBe(1);
    expect(currentPlanWeek("2026-11-16", "2026-11-22")).toBe(1);
    expect(currentPlanWeek("2026-11-16", "2026-11-23")).toBe(2);
    expect(currentPlanWeek("2026-11-21", "2026-11-20")).toBeNull();
  });
});

describe("/plan", () => {
  it("before onboarding → 409 not_onboarded", async () => {
    expect((await call("GET", "/plan")).status).toBe(409);
  });

  it("GET with no plan → { plan: null }", async () => {
    await onboard();
    expect(await json(call("GET", "/plan"))).toEqual({ plan: null });
  });

  it("PUT then GET returns weeks sorted with the current week", async () => {
    await onboard();
    const put = await call("PUT", "/plan", body);
    expect(put.status).toBe(200);
    const { plan } = await json<PlanRes>(call("GET", "/plan"));
    expect(plan?.weeks.map((w) => w.week_no)).toEqual([1, 2]);
    expect(plan?.current_week).toBe(1);
    expect(plan?.current).toEqual({ week_no: 1, title: "terminal, Git, JS core", topics: ["closures", "git rebase"] });
  });

  it("second PUT with fewer weeks leaves one active plan and no orphan weeks", async () => {
    await onboard();
    await call("PUT", "/plan", body);
    await call("PUT", "/plan", { ...body, name: "Renamed", weeks: [body.weeks[1]] });
    const db = getDb(env);
    const allPlans = await db.select().from(plans);
    expect(allPlans).toHaveLength(1);
    expect(allPlans[0]).toMatchObject({ name: "Renamed", active: true });
    expect(await db.select().from(planWeeks)).toHaveLength(1);
  });

  it("duplicate week_no → 400", async () => {
    await onboard();
    const res = await call("PUT", "/plan", { ...body, weeks: [body.weeks[0], body.weeks[0]] });
    expect(res.status).toBe(400);
  });
});

describe("/plan with a long plan", () => {
  it("stores 30 weeks (over D1's 100 bound parameters per statement)", async () => {
    await resetDb();
    await onboard();
    const weeks = Array.from({ length: 30 }, (_, i) => ({ week_no: i + 1, title: `Week ${i + 1}`, topics: ["a", "b"] }));
    const res = await call("PUT", "/plan", { name: "Long", start_date: "2026-11-16", weeks });
    expect(res.status).toBe(200);
    expect((await json<PlanRes>(res)).plan?.weeks).toHaveLength(30);
  });
});
