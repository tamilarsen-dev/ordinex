import { asc, eq } from "drizzle-orm";
import { daysBetween } from "../../shared/time";
import type { Db } from "../db/client";
import { planWeeks, plans } from "../db/schema";

/** SPEC §4.3: floor((today − start_date) / 7) + 1; null before the plan starts. */
export function currentPlanWeek(startDate: string, today: string): number | null {
  const days = daysBetween(startDate, today);
  return days < 0 ? null : Math.floor(days / 7) + 1;
}

export type PlanWeekJson = { week_no: number; title: string; topics: string[] };

export type PlanJson = {
  id: string;
  name: string;
  start_date: string;
  weeks: PlanWeekJson[];
  current_week: number | null;
  current: PlanWeekJson | null;
};

/** The active plan with its weeks, or null. */
export async function loadActivePlan(db: Db, today: string): Promise<PlanJson | null> {
  const [plan] = await db.select().from(plans).where(eq(plans.active, true)).limit(1);
  if (!plan) return null;
  const rows = await db.select().from(planWeeks).where(eq(planWeeks.planId, plan.id)).orderBy(asc(planWeeks.weekNo));
  const weeks = rows.map((w) => ({ week_no: w.weekNo, title: w.title, topics: w.topics }));
  const currentWeek = currentPlanWeek(plan.startDate, today);
  return {
    id: plan.id,
    name: plan.name,
    start_date: plan.startDate,
    weeks,
    current_week: currentWeek,
    current: weeks.find((w) => w.week_no === currentWeek) ?? null,
  };
}
