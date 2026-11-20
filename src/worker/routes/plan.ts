import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { planInput } from "../../shared/api";
import { ulid } from "../../shared/ulid";
import { getDb } from "../db/client";
import { planWeeks, plans } from "../db/schema";
import type { Deps } from "../deps";
import { requireDay } from "../domain/day";
import { loadActivePlan } from "../domain/plan";
import type { AppEnv } from "../env";
import { validate } from "../validate";

/** D1 allows 100 bound parameters per statement; a plan_weeks row binds 7. */
const WEEKS_PER_INSERT = 14;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function planRoutes(deps: Deps) {
  return new Hono<AppEnv>()
    .get("/", async (c) => {
      const day = await requireDay(c, deps);
      if (day instanceof Response) return day;
      return c.json({ plan: await loadActivePlan(getDb(c.env), day.today) });
    })

    .put("/", validate("json", planInput), async (c) => {
      const day = await requireDay(c, deps);
      if (day instanceof Response) return day;
      const input = c.req.valid("json");
      const db = getDb(c.env);
      const now = deps.now().toISOString();
      const [existing] = await db.select({ id: plans.id }).from(plans).where(eq(plans.active, true)).limit(1);
      const planId = existing?.id ?? ulid();

      const writePlan = existing
        ? db.update(plans).set({ name: input.name, startDate: input.start_date, updatedAt: now }).where(eq(plans.id, planId))
        : db.insert(plans).values({ id: planId, name: input.name, startDate: input.start_date, active: true, createdAt: now, updatedAt: now });
      const weekRows = input.weeks.map((w) => ({
        id: ulid(),
        planId,
        weekNo: w.week_no,
        title: w.title,
        topics: w.topics,
        createdAt: now,
        updatedAt: now,
      }));

      // One batch = one transaction: the plan never ends up half-replaced.
      await db.batch([
        writePlan,
        db.delete(planWeeks).where(eq(planWeeks.planId, planId)),
        ...chunk(weekRows, WEEKS_PER_INSERT).map((rows) => db.insert(planWeeks).values(rows)),
      ]);
      return c.json({ plan: await loadActivePlan(db, day.today) });
    });
}
